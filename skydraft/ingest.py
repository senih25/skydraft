"""Build the SkyDraft aggregate dataset from a local clone of the official GRID starter repo.

Usage:
    python -m skydraft.ingest --grid-dir ../stl-hackathon-2026-grid-starter --out data/dataset.json

License note: the generated dataset is an aggregate/extract of GRID data. It must stay
on the user's machine (``data/`` is gitignored) and is only for the Cloud9 x JetBrains
hackathon submission and judging materials. Never commit it.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import sys
import time
from collections import Counter, defaultdict
from compression import zstd
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .model import fit_model
from .roles import ROLE_ORDER, role_for


def _iso(dt: str) -> datetime:
    return datetime.fromisoformat(dt.replace("Z", "+00:00"))


def _parse_duration(value: str | None) -> int:
    """Parse ISO-8601 duration like PT29M58.019S into seconds."""
    if not value:
        return 0
    import re

    m = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?", value)
    if not m:
        return 0
    h, mi, s = m.groups()
    return int(h or 0) * 3600 + int(mi or 0) * 60 + int(float(s or 0))


def _read_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def _team_abbr(name: str) -> str:
    known = {
        "Cloud9 Kia": "C9",
        "Team Liquid Alienware": "TLA",
        "Team Liquid Honda": "TLH",
        "Shopify Rebellion": "SR",
        "FlyQuest": "FLY",
        "LYON": "LYON",
        "Dignitas": "DIG",
        "Sentinels": "SEN",
        "Disguised": "DSG",
        "100 Thieves": "100T",
        "LOUD": "LOUD",
    }
    if name in known:
        return known[name]
    parts = [p for p in name.replace("-", " ").split() if p]
    if len(parts) == 1:
        return parts[0][:4].upper()
    return "".join(p[0] for p in parts[:4]).upper()


def _roster_index(rows: list[dict[str, str]]) -> dict[tuple[str, str, str], dict[str, str]]:
    out: dict[tuple[str, str, str], dict[str, str]] = {}
    for r in rows:
        if r.get("title") != "lol":
            continue
        out[(r["game_id"], r["team_id"], r["character_name"])] = {
            "player": r["player_name"],
            "playerId": r["player_id"],
        }
    return out


TIMELINE_TYPES = {
    "team-destroyed-tower": "tower",
    "player-destroyed-tower": "tower",
    "player-completed-slayVoidGrub": "grubs",
    "team-completed-slayVoidGrub": "grubs",
    "player-completed-slayRiftHerald": "herald",
    "team-completed-slayRiftHerald": "herald",
    "player-completed-slayBaron": "baron",
    "team-completed-slayBaron": "baron",
    "player-completed-slayVoraciousAtakhan": "atakhan",
    "team-completed-slayVoraciousAtakhan": "atakhan",
}


def scan_series(path: Path) -> dict[str, Any]:
    """Stream one GRID series feed and return final game states plus first-objective events."""
    games: dict[str, dict[str, Any]] = {}
    timeline: list[dict[str, Any]] = []
    series_valid = True
    series_finished = True
    series_format = ""
    with zstd.open(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            try:
                env = json.loads(line)
            except json.JSONDecodeError:
                continue
            occurred = env.get("occurredAt", "")
            for e in env.get("events", []):
                if e.get("includesFullState") and e.get("seriesState"):
                    state = e["seriesState"]
                    series_valid = state.get("valid", series_valid)
                    series_finished = state.get("finished", series_finished)
                    series_format = state.get("format", series_format) or series_format
                    for g in state.get("games") or []:
                        gid = g.get("id")
                        if not gid:
                            continue
                        games[gid] = {
                            "id": gid,
                            "duration": g.get("duration"),
                            "clock": g.get("clock"),
                            "draftActions": [
                                {
                                    "sequenceNumber": a.get("sequenceNumber"),
                                    "type": a.get("type"),
                                    "drafter": {"id": (a.get("drafter") or {}).get("id")},
                                    "draftable": {"name": (a.get("draftable") or {}).get("name")},
                                }
                                for a in (g.get("draftActions") or [])
                            ],
                            "teams": [
                                {
                                    k: tm.get(k)
                                    for k in (
                                        "id", "name", "side", "won", "kills", "deaths", "score", "firstKill",
                                        "structuresDestroyed", "objectives", "visionScore", "visionScorePerMinute",
                                        "totalMoneyEarned", "moneyDifference",
                                    )
                                }
                                for tm in (g.get("teams") or [])
                            ],
                        }
                etype = e.get("type", "")
                category = TIMELINE_TYPES.get(etype)
                if category is None and "Drake" in etype and etype.endswith("Drake") and "slay" in etype:
                    category = "dragon"
                if category is None:
                    continue
                if category == "tower":
                    target = e.get("target") or {}
                    if target.get("type") != "tower":
                        continue
                    # first outer turret (ignore fountain/inhibitor-like entries)
                    tid = str(target.get("id", ""))
                    if "turret" not in tid and "tower" not in tid:
                        continue
                actor = e.get("actor") or {}
                state = actor.get("state") or {}
                side = state.get("side")
                if not side:
                    continue
                label = etype.split("-slay", 1)[-1] if "-slay" in etype else category
                timeline.append(
                    {
                        "occurredAt": occurred,
                        "category": category,
                        "label": label,
                        "side": side,
                    }
                )
    return {
        "games": games,
        "timeline": timeline,
        "valid": bool(series_valid),
        "finished": bool(series_finished),
        "format": series_format,
    }


def _objective_map(team_state: dict[str, Any]) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for o in team_state.get("objectives") or []:
        oid = o.get("id") or o.get("type")
        if oid:
            out[oid] = {
                "count": int(o.get("completionCount") or 0),
                "first": bool(o.get("completedFirst")),
            }
    return out


def _macro_for_team(team_state: dict[str, Any], duration_sec: int) -> dict[str, Any]:
    objs = _objective_map(team_state)

    def count(*ids: str) -> int:
        return sum(objs.get(i, {}).get("count", 0) for i in ids)

    def first(*ids: str) -> bool:
        return any(objs.get(i, {}).get("first", False) for i in ids)

    dragon_ids = [k for k in objs if ("Drake" in k or "Dragon" in k) and k.startswith("slay")]
    dragons = sum(objs[k]["count"] for k in dragon_ids)
    first_dragon_type = None
    for k in dragon_ids:
        if objs[k]["first"]:
            first_dragon_type = (
                k.replace("slay", "").replace("Drake", "").replace("Dragon", "").replace("Elder", "Elder ")
            ).strip()
            if not first_dragon_type:
                first_dragon_type = "Dragon"
            break
    vision_pm = team_state.get("visionScorePerMinute")
    if not vision_pm and duration_sec > 0:
        vision_pm = float(team_state.get("visionScore") or 0) / (duration_sec / 60.0)
    towers = count("destroyTower")
    return {
        "firstBlood": bool(team_state.get("firstKill")),
        "firstTower": first("destroyTower"),
        "firstDragon": first_dragon_type is not None,
        "firstDragonType": first_dragon_type,
        "firstHerald": first("slayRiftHerald"),
        "firstBaron": first("slayBaron"),
        "firstAtakhan": first("slayVoraciousAtakhan"),
        "dragons": dragons,
        "grubs": count("slayVoidGrub"),
        "heralds": count("slayRiftHerald"),
        "barons": count("slayBaron"),
        "atakhans": count("slayVoraciousAtakhan"),
        "towers": towers,
        "kills": int(team_state.get("kills") or team_state.get("score") or 0),
        "deaths": int(team_state.get("deaths") or 0),
        "gold": int(team_state.get("totalMoneyEarned") or 0),
        "goldDiff": int(team_state.get("moneyDifference") or 0),
        "visionPm": round(float(vision_pm or 0), 1),
    }


def _timeline_for_game(
    events: list[dict[str, Any]], started: datetime, ended: datetime
) -> dict[str, dict[str, Any]]:
    firsts: dict[str, dict[str, Any]] = {}
    for ev in events:
        if not ev.get("occurredAt"):
            continue
        t = _iso(ev["occurredAt"])
        if t < started or t >= ended:
            continue
        cat = ev["category"]
        if cat in ("tower", "dragon", "grubs", "herald", "baron", "atakhan") and cat not in firsts:
            firsts[cat] = {
                "sec": int(max(0, (t - started).total_seconds())),
                "side": ev["side"],
                "label": ev["label"],
            }
    return firsts


def build_dataset(grid_dir: Path, log=print) -> dict[str, Any]:
    t0 = time.time()
    meta_dir = grid_dir / "meta"
    lol_dir = grid_dir / "lol"

    meta_games = _read_csv(meta_dir / "games.csv")
    teams_meta = {r["team_id"]: r for r in _read_csv(meta_dir / "teams.csv") if r.get("title") == "lol"}
    rosters = _read_csv(meta_dir / "rosters.csv")
    roster_idx = _roster_index(rosters)
    series_rows = {r["series_id"]: r for r in _read_csv(lol_dir / "series.csv")}

    # gold games: valid finished LoL rows; de-duplicate by game_id preferring valid session
    latest: dict[str, dict[str, str]] = {}
    for r in meta_games:
        if r.get("title") != "lol":
            continue
        if r.get("finished") != "True" or r.get("session_valid") != "True":
            continue
        gid = r["game_id"]
        prev = latest.get(gid)
        if prev is None or int(r.get("session") or 0) >= int(prev.get("session") or 0):
            latest[gid] = r
    by_series: dict[str, list[dict[str, str]]] = defaultdict(list)
    for r in latest.values():
        by_series[r["series_id"]].append(r)

    log(f"Valid finished LoL games: {len(latest)} across {len(by_series)} series")

    cache_path = Path(__file__).resolve().parent.parent / "data" / "_scan_cache.json"
    cache: dict[str, Any] = {}
    if cache_path.exists():
        try:
            cache = json.loads(cache_path.read_text(encoding="utf-8"))
        except Exception:
            cache = {}
    cache_dirty = False

    games_out: list[dict[str, Any]] = []
    series_out: list[dict[str, Any]] = []
    fearless_violations = 0
    missing_states = 0
    scanned = 0
    for sid, srows in sorted(by_series.items()):
        srows.sort(key=lambda r: (int(r.get("game_number") or 0), r.get("started_at", "")))
        feed = lol_dir / f"events_{sid}_grid.jsonl.zst"
        scanned_data: dict[str, Any] = {"games": {}, "timeline": [], "valid": True, "finished": True, "format": ""}
        if sid in cache:
            scanned_data = cache[sid]
        elif feed.exists():
            try:
                scanned_data = scan_series(feed)
                cache[sid] = scanned_data
                cache_dirty = True
            except Exception as exc:  # keep going; log for visibility
                log(f"  ! scan failed for series {sid}: {exc}")
        scanned += 1
        if scanned % 50 == 0:
            log(f"  scanned {scanned}/{len(by_series)} series ({time.time() - t0:.0f}s)")

        picked_before: set[str] = set()
        game_ids_in_series: list[str] = []
        winner_count: Counter[str] = Counter()
        teams_by_id: dict[str, str] = {}
        event_list = scanned_data["timeline"]
        # compute per-game time windows using startedAt and next game's start
        parsed_starts = [
            (_iso(r["started_at"]) if r.get("started_at") else datetime.now(timezone.utc)) for r in srows
        ]
        for idx, r in enumerate(srows):
            gid = r["game_id"]
            full = scanned_data["games"].get(gid)
            if full is None:
                missing_states += 1
            start_dt = parsed_starts[idx]
            if idx + 1 < len(srows):
                end_dt = parsed_starts[idx + 1]
            else:
                dur = _parse_duration(full.get("duration") if full else None) or 2400
                end_dt = start_dt + timedelta(seconds=dur + 300)
            timeline = _timeline_for_game(event_list, start_dt, end_dt)

            blue_id, red_id = (
                (r["team1_id"], r["team2_id"])
                if r["team1_side"] == "blue"
                else (r["team2_id"], r["team1_id"])
            )
            teams_by_id = {r["team1_id"]: r["team1_name"], r["team2_id"]: r["team2_name"]}
            winner_side = "blue" if r["winner_team_id"] == blue_id else "red"
            winner_count[r["winner_team_id"]] += 1
            duration_sec = _parse_duration(full.get("duration") if full else None)
            if not duration_sec and full and full.get("clock"):
                duration_sec = int(full["clock"].get("currentSeconds") or 0)
            if not duration_sec:
                duration_sec = 1800

            actions: list[dict[str, Any]] = []
            picks: list[dict[str, Any]] = []
            if full:
                raw_actions = sorted(full.get("draftActions") or [], key=lambda a: a.get("sequenceNumber", 0))
                for a in raw_actions:
                    atype = a.get("type")
                    drafter = a.get("drafter") or {}
                    drafter_id = str(drafter.get("id") or "")
                    side = "blue" if drafter_id == blue_id else "red" if drafter_id == red_id else None
                    if atype not in ("ban", "pick") or side is None:
                        continue
                    champ = (a.get("draftable") or {}).get("name")
                    if not champ:
                        continue
                    item: dict[str, Any] = {
                        "seq": int(a.get("sequenceNumber") or len(actions) + 1),
                        "type": atype,
                        "side": side,
                        "champ": champ,
                    }
                    if atype == "pick":
                        tm = blue_id if side == "blue" else red_id
                        pinfo = roster_idx.get((gid, tm, champ))
                        item["player"] = pinfo["player"] if pinfo else None
                        item["role"] = role_for(champ)
                        picks.append(item)
                    actions.append(item)

            # Fallback if draftActions were unavailable: build picks from meta rosters
            if len(picks) < 10:
                picks = []
                for side, tid in (("blue", blue_id), ("red", red_id)):
                    for rr in rosters:
                        if rr.get("game_id") == gid and rr.get("team_id") == tid:
                            ch = rr["character_name"]
                            picks.append(
                                {
                                    "seq": 0,
                                    "type": "pick",
                                    "side": side,
                                    "champ": ch,
                                    "player": rr["player_name"],
                                    "role": role_for(ch),
                                }
                            )
                if not actions:
                    actions = [dict(p) for p in picks]

            fearless = sorted(picked_before)
            if int(r["game_number"]) > 1:
                reps = [p["champ"] for p in picks if p["champ"] in picked_before]
                if reps:
                    fearless_violations += 1
            picked_before.update(p["champ"] for p in picks)

            macro: dict[str, Any] = {}
            for side, tid in (("blue", blue_id), ("red", red_id)):
                tstate = None
                if full:
                    for tm in full.get("teams") or []:
                        if str(tm.get("id")) == tid:
                            tstate = tm
                            break
                base = _macro_for_team(tstate, duration_sec) if tstate else {
                    "firstBlood": False, "firstTower": False, "firstDragon": False, "firstDragonType": None,
                    "firstHerald": False, "firstBaron": False, "firstAtakhan": False, "dragons": 0, "grubs": 0,
                    "heralds": 0, "barons": 0, "atakhans": 0, "towers": 0, "kills": 0, "deaths": 0,
                    "gold": 0, "goldDiff": 0, "visionPm": 0,
                }
                base["side"] = side
                base["teamId"] = tid
                base["teamName"] = teams_by_id.get(tid, tid)
                base["won"] = winner_side == side
                base["timeline"] = {
                    "firstTower": timeline.get("tower"),
                    "firstDragon": timeline.get("dragon"),
                    "firstGrubs": timeline.get("grubs"),
                    "firstHerald": timeline.get("herald"),
                    "firstBaron": timeline.get("baron"),
                }
                macro[side] = base

            game_record = {
                "id": gid,
                "series": sid,
                "date": (r.get("started_at") or "")[:10],
                "startedAt": r.get("started_at"),
                "patch": r.get("patch") or "",
                "game": int(r.get("game_number") or 1),
                "bestOf": _best_of(scanned_data, full),
                "blue": blue_id,
                "red": red_id,
                "winner": winner_side,
                "duration": duration_sec,
                "draft": {"actions": actions, "picks": picks},
                "fearless": fearless,
                "macro": macro,
            }
            games_out.append(game_record)
            game_ids_in_series.append(gid)

        srow = series_rows.get(sid, {})
        team_ids = [r["team1_id"] for r in srows[:1]] + [r["team2_id"] for r in srows[:1]]
        series_out.append(
            {
                "id": sid,
                "date": (srows[0].get("started_at") or "")[:10],
                "event": srow.get("event") or "",
                "stage": srow.get("stage") or "",
                "bestOf": _best_of(scanned_data, None),
                "teams": team_ids,
                "teamNames": [teams_by_id.get(t, t) for t in team_ids],
                "winner": winner_count.most_common(1)[0][0] if winner_count else None,
                "score": {t: winner_count.get(t, 0) for t in team_ids},
                "games": game_ids_in_series,
                "patch": srows[0].get("patch") or "",
            }
        )

    if cache_dirty:
        try:
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            cache_path.write_text(json.dumps(cache, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        except Exception as exc:
            log(f"  ! could not write scan cache: {exc}")
    log(
        f"Scanned {scanned} series in {time.time() - t0:.1f}s; games={len(games_out)}; "
        f"missing full states={missing_states}; fearless repeat games={fearless_violations}"
    )

    # --- champion aggregate stats ---
    champ_stats: dict[str, dict[str, Any]] = {}
    for c in _read_csv(meta_dir / "characters.csv"):
        if c.get("title") == "lol":
            champ_stats[c["name"]] = {
                "id": c["name"], "name": c["name"], "role": role_for(c["name"]), "games": int(c.get("games_played") or 0),
                "picks": 0, "bans": 0, "wins": 0, "blueWins": 0, "blueGames": 0, "redWins": 0, "redGames": 0,
                "firstPick": 0,
            }
    for g in games_out:
        for a in g["draft"]["actions"]:
            ch = a["champ"]
            if ch not in champ_stats:
                champ_stats[ch] = {"id": ch, "name": ch, "role": role_for(ch), "games": 0, "picks": 0, "bans": 0,
                                   "wins": 0, "blueWins": 0, "blueGames": 0, "redWins": 0, "redGames": 0, "firstPick": 0}
            st = champ_stats[ch]
            if a["type"] == "ban":
                st["bans"] += 1
            else:
                st["picks"] += 1
                won = a["side"] == g["winner"]
                st["wins"] += 1 if won else 0
                st["firstPick"] += 1 if a["seq"] in (7, 8) or a["seq"] == 0 and a["side"] == "blue" else 0
                if a["side"] == "blue":
                    st["blueGames"] += 1
                    st["blueWins"] += 1 if won else 0
                else:
                    st["redGames"] += 1
                    st["redWins"] += 1 if won else 0
    total_games = max(1, len(games_out))
    for st in champ_stats.values():
        st["winRate"] = round(st["wins"] / st["picks"], 4) if st["picks"] else 0.0
        st["banRate"] = round(st["bans"] / total_games, 4)
        st["pickRate"] = round(st["picks"] / total_games, 4)
        st["presence"] = round((st["picks"] + st["bans"]) / total_games, 4)
        st["blueWinRate"] = round(st["blueWins"] / st["blueGames"], 4) if st["blueGames"] else 0.0
        st["redWinRate"] = round(st["redWins"] / st["redGames"], 4) if st["redGames"] else 0.0

    # --- team aggregates ---
    team_roll: dict[str, dict[str, Any]] = {}
    for tid, tm in teams_meta.items():
        team_roll[tid] = {
            "id": tid, "name": tm["name"], "abbr": _team_abbr(tm["name"]), "games": 0, "wins": 0, "losses": 0,
            "blueGames": 0, "blueWins": 0, "redGames": 0, "redWins": 0,
            "rawMacro": defaultdict(lambda: defaultdict(float)), "players": defaultdict(lambda: Counter()),
            "champions": Counter(), "recentSeries": [],
        }
    for g in games_out:
        for side in ("blue", "red"):
            tid = g[side]
            m = g["macro"][side]
            tr = team_roll.setdefault(tid, {
                "id": tid, "name": m["teamName"], "abbr": _team_abbr(m["teamName"]), "games": 0, "wins": 0,
                "losses": 0, "blueGames": 0, "blueWins": 0, "redGames": 0, "redWins": 0,
                "rawMacro": defaultdict(lambda: defaultdict(float)), "players": defaultdict(lambda: Counter()),
                "champions": Counter(), "recentSeries": [],
            })
            tr["name"] = m["teamName"]
            tr["games"] += 1
            won = g["winner"] == side
            tr["wins"] += 1 if won else 0
            tr["losses"] += 0 if won else 1
            if side == "blue":
                tr["blueGames"] += 1
                tr["blueWins"] += 1 if won else 0
            else:
                tr["redGames"] += 1
                tr["redWins"] += 1 if won else 0
            rm = tr["rawMacro"]
            rm["n"]["games"] += 1
            for key in ("firstBlood", "firstTower", "firstDragon", "firstHerald", "firstBaron", "firstAtakhan"):
                rm[key]["n"] += 1
                rm[key]["sum"] += 1 if m.get(key) else 0
            for key in ("dragons", "grubs", "heralds", "barons", "atakhans", "towers", "kills", "deaths", "gold", "goldDiff", "visionPm"):
                rm[key]["n"] += 1
                rm[key]["sum"] += float(m.get(key) or 0)
        for p in g["draft"]["picks"]:
            tid = g[p["side"]]
            tr = team_roll.get(tid)
            if not tr:
                continue
            if p.get("player"):
                tr["players"][p["player"]][p["champ"]] += 1
            tr["champions"][p["champ"]] += 1

    # attach series results/recent form
    team_series: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for s in series_out:
        for tid in s["teams"]:
            team_series[tid].append(s)
    teams_out: list[dict[str, Any]] = []
    for tid, tr in team_roll.items():
        games_n = tr["games"]
        if games_n == 0:
            continue
        macro_avg = {}
        for key in ("firstBlood", "firstTower", "firstDragon", "firstHerald", "firstBaron", "firstAtakhan"):
            n = tr["rawMacro"][key]["n"] or 1
            macro_avg[key] = round(tr["rawMacro"][key]["sum"] / n, 4)
        for key in ("dragons", "grubs", "heralds", "barons", "atakhans", "towers", "kills", "deaths", "goldDiff", "visionPm"):
            n = tr["rawMacro"][key]["n"] or 1
            macro_avg[key] = round(tr["rawMacro"][key]["sum"] / n, 2)
        macro_avg["gold"] = round(tr["rawMacro"]["gold"]["sum"] / (tr["rawMacro"]["gold"]["n"] or 1))
        players_out = []
        for pname, counter in tr["players"].items():
            top = counter.most_common(3)
            role_counts: Counter[str] = Counter()
            for ch, n in counter.items():
                role_counts[role_for(ch)] += n
            role = role_counts.most_common(1)[0][0] if role_counts else "Flex"
            players_out.append(
                {
                    "name": pname, "role": role, "games": sum(counter.values()),
                    "champions": [{"champ": c, "games": n} for c, n in top],
                }
            )
        players_out.sort(key=lambda x: (-x["games"], x["name"]))
        series_list = sorted(team_series.get(tid, []), key=lambda x: x["date"])
        recent = []
        for s in series_list[-8:]:
            opp = [t for t in s["teamNames"] if t != tr["name"]]
            opp_name = opp[0] if opp else "?"
            gf, ga = s["score"].get(tid, 0), sum(v for k, v in s["score"].items() if k != tid)
            recent.append({
                "seriesId": s["id"], "date": s["date"], "event": s["event"], "opponent": opp_name,
                "won": s["winner"] == tid, "score": f"{gf}-{ga}",
            })
        teams_out.append(
            {
                "id": tid, "name": tr["name"], "abbr": tr["abbr"], "games": games_n, "wins": tr["wins"],
                "losses": tr["losses"], "winRate": round(tr["wins"] / games_n, 4) if games_n else 0.0,
                "blueGames": tr["blueGames"], "blueWinRate": round(tr["blueWins"] / tr["blueGames"], 4) if tr["blueGames"] else 0.0,
                "redGames": tr["redGames"], "redWinRate": round(tr["redWins"] / tr["redGames"], 4) if tr["redGames"] else 0.0,
                "seriesCount": len(team_series.get(tid, [])),
                "macro": macro_avg,
                "players": players_out,
                "recent": recent,
            }
        )
    teams_out.sort(key=lambda t: (-t["games"], t["name"]))

    # --- macro model: live draft win probability ---
    draft_games = [g for g in games_out if len(g["draft"]["picks"]) == 10]
    model = fit_model(draft_games)

    counts = {
        "series": len(series_out),
        "games": len(games_out),
        "teams": len(teams_out),
        "champions": len(champ_stats),
        "patches": sorted({g["patch"] for g in games_out if g["patch"]}, key=_patch_key),
        "dateStart": min((g["date"] for g in games_out), default=""),
        "dateEnd": max((g["date"] for g in games_out), default=""),
        "fearlessRepeatGames": fearless_violations,
        "missingFullStates": missing_states,
    }

    dataset = {
        "meta": {
            "version": "1.0",
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "source": "Official esports data from GRID via cloud9esports/stl-hackathon-2026-grid-starter",
            "synthetic": False,
            "licenseNotice": "Aggregated from GRID data for the Cloud9 x JetBrains hackathon only. Not for redistribution.",
            "counts": counts,
        },
        "champions": sorted(champ_stats.values(), key=lambda c: (-c["picks"], c["name"])),
        "teams": teams_out,
        "games": games_out,
        "series": series_out,
        "model": model,
        "roleOrder": ROLE_ORDER,
    }
    return dataset


def _patch_key(p: str) -> tuple[int, ...]:
    try:
        return tuple(int(x) for x in p.split("."))
    except ValueError:
        return (0,)


def _best_of(scanned: dict[str, Any], full: dict[str, Any] | None) -> int:
    fmt = str(scanned.get("format") or "")
    if not fmt and full and full.get("format"):
        fmt = str(full.get("format"))
    digits = "".join(ch for ch in fmt if ch.isdigit())
    if digits:
        try:
            return int(digits)
        except ValueError:
            pass
    return 3


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build SkyDraft dataset from the GRID starter repo")
    parser.add_argument("--grid-dir", default="../stl-hackathon-2026-grid-starter", help="Path to the GRID starter repo")
    parser.add_argument("--out", default="data/dataset.json", help="Output JSON path")
    args = parser.parse_args(argv)
    grid_dir = Path(args.grid_dir).resolve()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    if not (grid_dir / "meta" / "games.csv").exists():
        print(f"GRID starter repo not found at {grid_dir}", file=sys.stderr)
        return 2
    dataset = build_dataset(grid_dir)
    out.write_text(json.dumps(dataset, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_mb = out.stat().st_size / (1024 * 1024)
    print(f"Wrote {out} ({size_mb:.2f} MB)")
    print("Counts:", json.dumps(dataset["meta"]["counts"], ensure_ascii=False))
    print("Model metrics:", json.dumps({k: v for k, v in dataset["model"].items() if k not in ("weights",)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
