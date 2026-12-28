"""Generate a deterministic, schema-identical synthetic dataset for the public demo.

Why this exists: the official GRID dataset license forbids redistribution and derived
datasets outside the user's machine. The public GitHub Pages build therefore ships this
synthetic dataset, clearly labelled in the UI, while the real GRID-powered build runs
locally from data/dataset.json.

Usage:
    python -m skydraft.demo --out web/public/data/dataset.json
"""

from __future__ import annotations

import argparse
import json
import math
import random
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from .model import fit_model
from .roles import _EXPLICIT, ROLE_ORDER, role_for

# Public team identities and strength priors for the synthetic league.
TEAMS: list[tuple[str, str, str, str, float]] = [
    # id, name, abbr, league, synthetic strength
    ("47351", "Cloud9 Kia", "C9", "LCS", 1620),
    ("54198", "LYON", "LYON", "LCS", 1660),
    ("340", "FlyQuest", "FLY", "LCS", 1605),
    ("47363", "Team Liquid Alienware", "TLA", "LCS", 1625),
    ("53073", "Shopify Rebellion", "SR", "LCS", 1520),
    ("56389", "Sentinels", "SEN", "LCS", 1480),
    ("47499", "Dignitas", "DIG", "LCS", 1470),
    ("52416", "Disguised", "DSG", "LCS", 1490),
    ("53165", "Karmine Corp", "KC", "LEC", 1650),
    ("47380", "G2 Esports", "G2", "LEC", 1680),
    ("47619", "Movistar KOI", "MKOI", "LEC", 1620),
    ("47376", "Fnatic", "FNC", "LEC", 1580),
    ("53168", "GIANTX", "GX", "LEC", 1560),
    ("47370", "Team Vitality", "VIT", "LEC", 1590),
    ("47435", "Team Heretics", "TH", "LEC", 1540),
    ("353", "SK Gaming", "SK", "LEC", 1500),
    ("47494", "T1", "T1", "LCK", 1700),
    ("47558", "Gen.G Esports", "GEN", "LCK", 1710),
    ("406", "Hanwha Life Esports", "HLE", "LCK", 1660),
    ("48179", "Dplus KIA", "DK", "LCK", 1600),
    ("407", "KT Rolster", "KT", "LCK", 1590),
    ("52747", "NONGSHIM RED FORCE", "NS", "LCK", 1540),
    ("4035", "BNK FearX", "FOX", "LCK", 1530),
    ("47961", "DRX", "DRX", "LCK", 1500),
    ("47960", "LOUD", "LOUD", "LTA South", 1570),
    ("52573", "RED Kalunga", "RED", "LTA South", 1560),
    ("3389", "Pain Gaming", "PAIN", "LTA South", 1540),
    ("48173", "Vivo Keyd Stars", "VKS", "LTA South", 1530),
    ("47389", "FURIA", "FUR", "LTA South", 1510),
    ("54284", "Isurus", "ISG", "LTA South", 1480),
    ("48070", "Fluxo W7M", "FLUX", "LTA South", 1470),
    ("47757", "LEVIATÁN", "LEV", "LTA South", 1490),
]

LEAGUE_EVENTS = {
    "LCS": "LCS",
    "LEC": "LEC",
    "LCK": "LCK",
    "LTA South": "LTA South",
}

C9_ROSTER = {"Top": "Thanatos", "Jungle": "Blaber", "Mid": "Loki", "ADC": "Zven", "Support": "Vulcan"}
LYON_ROSTER = {"Top": "Licorice", "Jungle": "Oddielan", "Mid": "Saint", "ADC": "Hena", "Support": "Lyonz"}

HANDLES = [
    "Aero", "Atlas", "Bolt", "Cipher", "Dusk", "Echo", "Flux", "Ghost", "Halo", "Ion",
    "Jolt", "Kite", "Lynx", "Mako", "Nova", "Onyx", "Pike", "Quill", "Rift", "Spark",
    "Talon", "Umbra", "Vex", "Wisp", "Xeno", "Yuki", "Zephyr", "Ace", "Blaze", "Cove",
    "Drift", "Ember", "Frost", "Glint", "Haze", "Iris", "Jade", "Krypt", "Lumen", "Mira",
]


def _team_players(team: tuple[str, str, str, str, float], all_handles: list[str]) -> dict[str, str]:
    if team[0] == "47351":
        return C9_ROSTER
    if team[0] == "54198":
        return LYON_ROSTER
    base = sum(ord(ch) for ch in team[2])
    players = {}
    for i, role in enumerate(ROLE_ORDER):
        players[role] = all_handles[(base + i * 17) % len(all_handles)]
    # make handles unique within a team
    used = set()
    for role in ROLE_ORDER:
        name = players[role]
        n = 1
        while name in used:
            n += 1
            name = f"{players[role]}{n}"
        players[role] = name
        used.add(name)
    return players


def _iso(d: date, hour: int = 18) -> str:
    return f"{d.isoformat()}T{hour:02d}:00:00.000Z"


def _patch_for(d: date) -> str:
    # synthetic patch cadence roughly matching 2025/2026 numbering
    month = d.month
    year = d.year
    if year == 2025:
        return f"15.{max(1, month)}"
    return f"16.{max(1, month)}"


def _weighted_choice(rng: random.Random, items: list[tuple[str, float]]) -> str:
    total = sum(max(0.0001, w) for _, w in items)
    r = rng.random() * total
    acc = 0.0
    for item, w in items:
        acc += max(0.0001, w)
        if r <= acc:
            return item
    return items[-1][0]


def build_demo() -> dict[str, Any]:
    rng = random.Random(20261228)
    team_by_league: dict[str, list[tuple[str, str, str, str, float]]] = defaultdict(list)
    for t in TEAMS:
        team_by_league[t[3]].append(t)
    champions_by_role: dict[str, list[str]] = {r: [] for r in ROLE_ORDER}
    for champ in _EXPLICIT:
        champions_by_role[role_for(champ)].append(champ)
    for r in champions_by_role:
        champions_by_role[r].sort()

    # hidden champion strength and team-specific draft preferences
    champ_strength = {c: rng.gauss(0.0, 0.16) for c in _EXPLICIT}
    team_pref: dict[str, dict[str, float]] = {}
    all_handles = [f"{h}{i}" for i in range(1, 6) for h in HANDLES]
    for t in TEAMS:
        pref = {c: champ_strength[c] + rng.gauss(0.0, 0.34) for c in _EXPLICIT}
        if t[0] == "54198":  # LYON synthetic comfort picks
            for c, bonus in {"Rumble": 1.1, "Yunara": 1.0, "Ryze": 0.9, "Lulu": 0.9, "Xin Zhao": 0.7, "Azir": 0.6}.items():
                pref[c] += bonus
        if t[0] == "47351":  # Cloud9 synthetic comfort picks
            for c, bonus in {"Ezreal": 1.0, "Corki": 0.9, "K'Sante": 0.8, "Gnar": 0.8, "Nautilus": 0.7, "Varus": 0.6}.items():
                pref[c] += bonus
        team_pref[t[0]] = pref

    rosters = {t[0]: _team_players(t, all_handles) for t in TEAMS}

    # ---------- schedule ----------
    schedule: list[dict[str, Any]] = []
    for season in (2025, 2026):
        for league, teams in team_by_league.items():
            splits = 3 if (league == "LCS" and season == 2026) else 2
            for split in range(1, splits + 1):
                start_month = 1 if split == 1 else 6 if split == 2 else 9
                pairs = []
                for i in range(len(teams)):
                    for j in range(i + 1, len(teams)):
                        pairs.append((teams[i], teams[j]))
                rng.shuffle(pairs)
                base = date(season, start_month, 1 if split != 1 else 10)
                for idx, (a, b) in enumerate(pairs):
                    d = base + timedelta(days=(idx * (24 if split == 3 else 74)) // max(1, len(pairs)) + (idx % 3))
                    event = f"{LEAGUE_EVENTS[league]} - Split {split} {season}"
                    schedule.append({"date": d, "event": event, "stage": "Regular Season", "a": a, "b": b, "bestOf": 3})
            # LCS Split 3 2026 playoffs: top 4 strength teams, BO5
            if league == "LCS" and season == 2026:
                top4 = sorted(teams, key=lambda t: -t[4])[:4]  # LYON, TLA, C9, FLY
                playoff_pairs = [(top4[0], top4[3]), (top4[1], top4[2]), (top4[1], top4[3]), (top4[0], top4[2])]
                for idx, (a, b) in enumerate(playoff_pairs):
                    schedule.append(
                        {
                            "date": date(2026, 10, 3) + timedelta(days=idx * 5),
                            "event": "LCS - Split 3 2026",
                            "stage": "Playoffs",
                            "a": a,
                            "b": b,
                            "bestOf": 5,
                        }
                    )
    schedule.sort(key=lambda s: (s["date"], s["event"], s["a"][2], s["b"][2]))

    games: list[dict[str, Any]] = []
    series_out: list[dict[str, Any]] = []
    series_counter = 3000000

    for sc in schedule:
        series_counter += 1
        sid = str(series_counter)
        team_a, team_b = sc["a"], sc["b"]
        best_of = sc["bestOf"]
        wins_needed = best_of // 2 + 1
        score = {team_a[0]: 0, team_b[0]: 0}
        game_records: list[dict[str, Any]] = []
        # first side: A is blue in game 1 for simplicity, alternate after
        for gnum in range(1, best_of + 1):
            if score[team_a[0]] >= wins_needed or score[team_b[0]] >= wins_needed:
                break
            blue_team, red_team = (team_a, team_b) if gnum % 2 == 1 else (team_b, team_a)
            blue_id, red_id = blue_team[0], red_team[0]
            prior_picks: set[str] = set()
            for prev in game_records:
                for p in prev["draft"]["picks"]:
                    prior_picks.add(p["champ"])

            available = set(_EXPLICIT.keys()) - prior_picks
            actions: list[dict[str, Any]] = []
            picks: list[dict[str, Any]] = []
            order = [
                (1, "ban", "blue"), (2, "ban", "red"), (3, "ban", "blue"), (4, "ban", "red"), (5, "ban", "blue"), (6, "ban", "red"),
                (7, "pick", "blue"), (8, "pick", "red"), (9, "pick", "red"), (10, "pick", "blue"), (11, "pick", "blue"), (12, "pick", "red"),
                (13, "ban", "red"), (14, "ban", "blue"), (15, "ban", "red"), (16, "ban", "blue"),
                (17, "pick", "red"), (18, "pick", "blue"), (19, "pick", "blue"), (20, "pick", "red"),
            ]
            for seq, atype, side in order:
                tid = blue_id if side == "blue" else red_id
                opp_id = red_id if side == "blue" else blue_id
                if atype == "ban":
                    # ban from opponent's preferred pool
                    opp_pref = team_pref[opp_id]
                    candidates = sorted(
                        [c for c in available if c not in prior_picks],
                        key=lambda c: -(opp_pref[c] + rng.gauss(0, 0.25)),
                    )[:10]
                    champ = _weighted_choice(rng, [(c, 1.0 + max(0.0, opp_pref[c]) * 2.0) for c in candidates])
                    actions.append({"seq": seq, "type": "ban", "side": side, "champ": champ})
                    available.discard(champ)
                else:
                    side_picks = [p for p in picks if p["side"] == side]
                    filled = {p["role"] for p in side_picks}
                    missing = [r for r in ROLE_ORDER if r not in filled]
                    role_pool = missing if missing else ROLE_ORDER
                    candidates = []
                    for r in role_pool:
                        for c in champions_by_role[r]:
                            if c in available:
                                candidates.append((c, role_for(c)))
                    if not candidates:
                        candidates = [(c, role_for(c)) for c in sorted(available)][:30]
                    # pick a role (first missing role, sometimes random among missing for flex)
                    role_need = role_pool[0]
                    role_candidates = [(c, r) for c, r in candidates if r == role_need]
                    if not role_candidates:
                        role_candidates = candidates
                    pref = team_pref[tid]
                    ranked = sorted(role_candidates, key=lambda cr: -(pref[cr[0]] + rng.gauss(0, 0.2)))
                    top = ranked[: min(4, len(ranked))]
                    chosen = _weighted_choice(rng, [(c, 1.0 + max(0.1, pref[c] + 1.0)) for c, _ in top])
                    chosen_role = role_for(chosen)
                    player = rosters[tid][chosen_role]
                    pick = {
                        "seq": seq, "type": "pick", "side": side, "champ": chosen,
                        "player": player, "role": chosen_role,
                    }
                    actions.append(pick)
                    picks.append(pick)
                    available.discard(chosen)

            # winner simulation: Elo + side + additive champion strength
            blue_champ_sum = sum(champ_strength.get(p["champ"], 0.0) for p in picks if p["side"] == "blue")
            red_champ_sum = sum(champ_strength.get(p["champ"], 0.0) for p in picks if p["side"] == "red")
            logit = 0.16 + 2.2 * ((blue_team[4] - red_team[4]) / 400.0) + (blue_champ_sum - red_champ_sum)
            p_blue = 1.0 / (1.0 + math.exp(-logit))
            blue_won = rng.random() < p_blue
            winner_side = "blue" if blue_won else "red"
            if blue_won:
                score[blue_id] += 1
            else:
                score[red_id] += 1

            duration = rng.randint(1500, 2350)
            patch = _patch_for(sc["date"])
            # ------ synthetic macro stats ------
            def side_strength(team: tuple[str, str, str, str, float]) -> float:
                return max(0.25, min(0.9, 0.5 + (team[4] - 1560) / 720.0))

            bs, rs = side_strength(blue_team), side_strength(red_team)
            if blue_won:
                bs += 0.03
            else:
                rs += 0.03
            first_blue = {
                "firstBlood": rng.random() < 0.5 + (bs - rs) * 0.6,
                "firstTower": rng.random() < 0.5 + (bs - rs) * 0.7,
                "firstDragon": rng.random() < 0.5 + (bs - rs) * 0.75,
                "firstHerald": rng.random() < 0.5 + (bs - rs) * 0.65,
                "firstBaron": rng.random() < 0.5 + (bs - rs) * 0.7,
                "firstAtakhan": rng.random() < 0.12,
            }
            first_red = {k: (not v if k != "firstAtakhan" else rng.random() < 0.12) for k, v in first_blue.items()}
            # rare Atakhan both/neither: keep at most one
            if first_blue["firstAtakhan"] and first_red["firstAtakhan"]:
                first_red["firstAtakhan"] = False
            macro: dict[str, Any] = {}
            for side, team, firsts, opp_firsts in (
                ("blue", blue_team, first_blue, first_red),
                ("red", red_team, first_red, first_blue),
            ):
                s_win = team[0] == (blue_id if blue_won else red_id)
                base = side_strength(team)
                kills = rng.randint(9, 20) + (4 if s_win else 0)
                deaths = rng.randint(7, 17) + (0 if s_win else 3)
                towers = rng.randint(3, 9) + (3 if s_win else -1)
                dragons = rng.randint(1, 4) + (1 if s_win else 0)
                grubs = rng.randint(0, 3)
                barons = rng.randint(0, 2) + (1 if s_win else 0)
                gold = 52000 + rng.randint(-4000, 9000) + (5000 if s_win else -3500)
                gold_diff = abs(gold - 61000) * (1 if s_win else -1)
                vision = round(8.2 + (team[4] - 1550) / 260.0 + rng.gauss(0, 0.45), 1)
                note: dict[str, Any] = {
                    "firstBlood": firsts["firstBlood"],
                    "firstTower": firsts["firstTower"],
                    "firstDragon": firsts["firstDragon"],
                    "firstDragonType": rng.choice(["Infernal", "Mountain", "Ocean", "Cloud", "Hextech", "Chemtech"]) if firsts["firstDragon"] else None,
                    "firstHerald": firsts["firstHerald"],
                    "firstBaron": firsts["firstBaron"],
                    "firstAtakhan": firsts["firstAtakhan"],
                    "dragons": max(0, dragons),
                    "grubs": grubs,
                    "heralds": rng.randint(0, 2),
                    "barons": max(0, barons),
                    "atakhans": 1 if firsts["firstAtakhan"] else 0,
                    "towers": max(0, towers),
                    "kills": kills,
                    "deaths": deaths,
                    "gold": gold,
                    "goldDiff": gold_diff,
                    "visionPm": vision,
                    "side": side,
                    "teamId": team[0],
                    "teamName": team[1],
                    "won": s_win,
                    "timeline": {
                        "firstTower": {"sec": rng.randint(560, 920), "side": side, "label": "tower"} if firsts["firstTower"] else None,
                        "firstDragon": {"sec": rng.randint(330, 560), "side": side, "label": "drake"} if firsts["firstDragon"] else None,
                        "firstGrubs": {"sec": rng.randint(300, 480), "side": side, "label": "grubs"} if grubs > 0 else None,
                        "firstHerald": {"sec": rng.randint(650, 980), "side": side, "label": "herald"} if firsts["firstHerald"] else None,
                        "firstBaron": {"sec": rng.randint(1150, 1550), "side": side, "label": "baron"} if firsts["firstBaron"] else None,
                    },
                }
                macro[side] = note

            game_id = f"demo-{sid}-g{gnum}"
            game_record = {
                "id": game_id,
                "series": sid,
                "date": sc["date"].isoformat(),
                "startedAt": _iso(sc["date"], 17 + gnum),
                "patch": patch,
                "game": gnum,
                "bestOf": best_of,
                "blue": blue_id,
                "red": red_id,
                "winner": winner_side,
                "duration": duration,
                "draft": {"actions": actions, "picks": picks},
                "fearless": sorted(prior_picks),
                "macro": macro,
            }
            games.append(game_record)
            game_records.append(game_record)

        winner_id = team_a[0] if score[team_a[0]] > score[team_b[0]] else team_b[0]
        series_out.append(
            {
                "id": sid,
                "date": sc["date"].isoformat(),
                "event": sc["event"],
                "stage": sc["stage"],
                "bestOf": best_of,
                "teams": [team_a[0], team_b[0]],
                "teamNames": [team_a[1], team_b[1]],
                "winner": winner_id,
                "score": score,
                "games": [g["id"] for g in game_records],
                "patch": game_records[0]["patch"],
            }
        )

    # ---------- aggregates ----------
    champ_stats: dict[str, dict[str, Any]] = {}
    for c in _EXPLICIT:
        champ_stats[c] = {
            "id": c, "name": c, "role": role_for(c), "games": len(games), "picks": 0, "bans": 0, "wins": 0,
            "blueWins": 0, "blueGames": 0, "redWins": 0, "redGames": 0, "firstPick": 0,
        }
    for g in games:
        for a in g["draft"]["actions"]:
            st = champ_stats[a["champ"]]
            if a["type"] == "ban":
                st["bans"] += 1
            else:
                st["picks"] += 1
                won = a["side"] == g["winner"]
                st["wins"] += 1 if won else 0
                st["firstPick"] += 1 if a["seq"] in (7, 8) else 0
                if a["side"] == "blue":
                    st["blueGames"] += 1
                    st["blueWins"] += 1 if won else 0
                else:
                    st["redGames"] += 1
                    st["redWins"] += 1 if won else 0
    total_games = max(1, len(games))
    for st in champ_stats.values():
        st["winRate"] = round(st["wins"] / st["picks"], 4) if st["picks"] else 0.0
        st["banRate"] = round(st["bans"] / total_games, 4)
        st["pickRate"] = round(st["picks"] / total_games, 4)
        st["presence"] = round((st["picks"] + st["bans"]) / total_games, 4)
        st["blueWinRate"] = round(st["blueWins"] / st["blueGames"], 4) if st["blueGames"] else 0.0
        st["redWinRate"] = round(st["redWins"] / st["redGames"], 4) if st["redGames"] else 0.0

    team_games: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for g in games:
        for side in ("blue", "red"):
            team_games[g[side]].append(g)
    team_series_map: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for s in series_out:
        for tid in s["teams"]:
            team_series_map[tid].append(s)

    teams_out: list[dict[str, Any]] = []
    for t in TEAMS:
        tid, name, abbr = t[0], t[1], t[2]
        tgs = team_games.get(tid, [])
        n = len(tgs)
        wins = sum(1 for g in tgs if g["winner"] == ("blue" if g["blue"] == tid else "red"))
        blue_n = sum(1 for g in tgs if g["blue"] == tid)
        blue_w = sum(1 for g in tgs if g["blue"] == tid and g["winner"] == "blue")
        red_n = sum(1 for g in tgs if g["red"] == tid)
        red_w = sum(1 for g in tgs if g["red"] == tid and g["winner"] == "red")
        sums: dict[str, float] = defaultdict(float)
        rate_keys = ("firstBlood", "firstTower", "firstDragon", "firstHerald", "firstBaron", "firstAtakhan")
        avg_keys = ("dragons", "grubs", "heralds", "barons", "atakhans", "towers", "kills", "deaths", "goldDiff", "visionPm", "gold")
        for g in tgs:
            side = "blue" if g["blue"] == tid else "red"
            m = g["macro"][side]
            for k in rate_keys:
                sums[k] += 1 if m.get(k) else 0
            for k in avg_keys:
                sums[k] += float(m.get(k) or 0)
        macro_avg: dict[str, Any] = {
            k: round(sums[k] / n, 4) if n else 0.0 for k in rate_keys
        }
        for k in avg_keys:
            macro_avg[k] = round(sums[k] / n, 2) if n else 0.0
        if n:
            macro_avg["gold"] = int(sums["gold"] / n)
        # players and champion counts
        pcount: dict[str, Counter[str]] = defaultdict(Counter)
        for g in tgs:
            for p in g["draft"]["picks"]:
                if g[p["side"]] == tid and p.get("player"):
                    pcount[p["player"]][p["champ"]] += 1
        players_out = []
        for pname, counter in pcount.items():
            role_counts: Counter[str] = Counter()
            for ch, cnt in counter.items():
                role_counts[role_for(ch)] += cnt
            role = role_counts.most_common(1)[0][0] if role_counts else "Flex"
            players_out.append(
                {
                    "name": pname, "role": role, "games": sum(counter.values()),
                    "champions": [{"champ": c, "games": cnt} for c, cnt in counter.most_common(3)],
                }
            )
        players_out.sort(key=lambda x: (-x["games"], x["name"]))
        slist = sorted(team_series_map.get(tid, []), key=lambda s: s["date"])
        recent = []
        for s in slist[-8:]:
            opp = [x for x in s["teamNames"] if x != name]
            opp_id = [x for x in s["teams"] if x != tid]
            gf, ga = s["score"].get(tid, 0), s["score"].get(opp_id[0], 0) if opp_id else 0
            recent.append(
                {
                    "seriesId": s["id"], "date": s["date"], "event": s["event"],
                    "opponent": opp[0] if opp else "?", "won": s["winner"] == tid, "score": f"{gf}-{ga}",
                }
            )
        teams_out.append(
            {
                "id": tid, "name": name, "abbr": abbr, "games": n, "wins": wins, "losses": n - wins,
                "winRate": round(wins / n, 4) if n else 0.0,
                "blueGames": blue_n, "blueWinRate": round(blue_w / blue_n, 4) if blue_n else 0.0,
                "redGames": red_n, "redWinRate": round(red_w / red_n, 4) if red_n else 0.0,
                "seriesCount": len(team_series_map.get(tid, [])),
                "macro": macro_avg,
                "players": players_out,
                "recent": recent,
            }
        )
    teams_out.sort(key=lambda tm: (-tm["games"], tm["name"]))

    model = fit_model([g for g in games if len(g["draft"]["picks"]) == 10])

    patches = sorted({g["patch"] for g in games}, key=lambda p: tuple(int(x) for x in p.split(".")))
    return {
        "meta": {
            "version": "1.0-demo",
            "generatedAt": "2026-12-28T00:00:00+00:00",
            "source": "Synthetic demo dataset generated by skydraft.demo — schema-identical to the GRID pipeline",
            "synthetic": True,
            "licenseNotice": "Synthetic demonstration data. Not real match data and not derived from GRID.",
            "counts": {
                "series": len(series_out),
                "games": len(games),
                "teams": len(teams_out),
                "champions": len(champ_stats),
                "patches": patches,
                "dateStart": min(g["date"] for g in games),
                "dateEnd": max(g["date"] for g in games),
                "fearlessRepeatGames": 0,
                "missingFullStates": 0,
            },
        },
        "champions": sorted(champ_stats.values(), key=lambda c: (-c["picks"], c["name"])),
        "teams": teams_out,
        "games": games,
        "series": series_out,
        "model": model,
        "roleOrder": ROLE_ORDER,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate the synthetic SkyDraft public demo dataset")
    parser.add_argument("--out", default="web/public/data/dataset.json")
    args = parser.parse_args(argv)
    dataset = build_demo()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(dataset, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(
        f"Wrote synthetic demo dataset: {out} ({out.stat().st_size / 1024:.0f} KB) — "
        f"{dataset['meta']['counts']['series']} series, {dataset['meta']['counts']['games']} games, "
        f"{dataset['meta']['counts']['teams']} teams"
    )
    print("Demo model metrics:", json.dumps(dataset["model"]["metrics"]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
