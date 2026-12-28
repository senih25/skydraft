"""Pipeline and synthetic-demo tests that run without the licensed GRID data."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest

from skydraft.demo import build_demo
from skydraft.ingest import _macro_for_team, _parse_duration, _timeline_for_game
from skydraft.roles import ROLE_ORDER, role_for


@pytest.fixture(scope="module")
def demo():
    return build_demo()


def test_demo_schema_is_complete(demo):
    assert demo["meta"]["synthetic"] is True
    counts = demo["meta"]["counts"]
    assert counts["series"] > 100
    assert counts["games"] > 500
    assert counts["teams"] >= 30
    assert counts["champions"] > 100
    assert len(demo["teams"]) == counts["teams"]
    assert len(demo["games"]) == counts["games"]
    assert len(demo["series"]) == counts["series"]
    assert demo["roleOrder"] == ROLE_ORDER
    # every game has the fields the UI reads
    for g in demo["games"][:25]:
        assert g["draft"]["actions"] and len(g["draft"]["picks"]) == 10
        assert set(g["macro"].keys()) == {"blue", "red"}
        assert g["winner"] in ("blue", "red")
        assert isinstance(g["fearless"], list)
        for side in ("blue", "red"):
            m = g["macro"][side]
            assert m["side"] == side
            assert m["teamId"] == g[side]
            assert isinstance(m["visionPm"], (int, float))
            assert isinstance(m["firstDragon"], bool)


def test_demo_fearless_rules_hold(demo):
    """No champion picked in an earlier game of a series is picked again."""
    violations = 0
    for g in demo["games"]:
        if g["game"] > 1:
            picked_prior = set(g["fearless"])
            for p in g["draft"]["picks"]:
                if p["champ"] in picked_prior:
                    violations += 1
    assert violations == 0
    assert demo["meta"]["counts"]["fearlessRepeatGames"] == 0
    # game 2 always has 10 prior picks removed
    g2 = [g for g in demo["games"] if g["game"] == 2]
    assert g2 and all(len(g["fearless"]) == 10 for g in g2)


def test_draft_actions_are_well_formed(demo):
    for g in demo["games"]:
        actions = g["draft"]["actions"]
        if len(actions) == 20:
            assert [a["seq"] for a in actions] == list(range(1, 21))
            assert sum(1 for a in actions if a["type"] == "ban") == 10
            assert sum(1 for a in actions if a["type"] == "pick") == 10
            champs = [a["champ"] for a in actions]
            assert len(champs) == len(set(champs)), "a champion cannot be banned and picked in the same game"
            for p in g["draft"]["picks"]:
                assert p["role"] in ROLE_ORDER
                assert p["player"]


def test_demo_model_metrics_are_present_and_plausible(demo):
    model = demo["model"]
    assert model["trainedGames"] == sum(1 for g in demo["games"] if len(g["draft"]["picks"]) == 10)
    assert len(model["weights"]) == model["champions"]
    for key in ("holdoutAccuracy", "holdoutLogLoss", "cvAccuracy", "cvLogLoss"):
        assert isinstance(model["metrics"][key], float)
    assert 0.4 <= model["metrics"]["holdoutAccuracy"] <= 0.85
    assert 0.4 <= model["metrics"]["cvAccuracy"] <= 0.85
    assert model["calibration"], "calibration bins must not be empty"
    # team ratings cover every team
    for t in demo["teams"]:
        assert t["id"] in model["teamRatings"]


def test_team_aggregates_match_games(demo):
    for team in demo["teams"][:8]:
        games = [g for g in demo["games"] if g["blue"] == team["id"] or g["red"] == team["id"]]
        assert team["games"] == len(games)
        wins = sum(1 for g in games if g["winner"] == ("blue" if g["blue"] == team["id"] else "red"))
        assert team["wins"] == wins
        assert team["losses"] == len(games) - wins


# ---------- unit tests for pure ingest helpers ----------


def test_parse_duration():
    assert _parse_duration("PT29M58.019S") == 1798
    assert _parse_duration("PT1H2M3S") == 3723
    assert _parse_duration(None) == 0


def test_macro_for_team_counts_objectives_and_flags():
    team_state = {
        "firstKill": True,
        "visionScorePerMinute": 9.5,
        "kills": 15,
        "deaths": 8,
        "totalMoneyEarned": 62000,
        "moneyDifference": 4200,
        "objectives": [
            {"id": "destroyTower", "completionCount": 8, "completedFirst": True},
            {"id": "slayInfernalDrake", "completionCount": 2, "completedFirst": True},
            {"id": "slayOceanDrake", "completionCount": 1, "completedFirst": False},
            {"id": "slayVoidGrub", "completionCount": 3, "completedFirst": False},
            {"id": "slayRiftHerald", "completionCount": 1, "completedFirst": True},
            {"id": "slayBaron", "completionCount": 1, "completedFirst": False},
            {"id": "slayVoraciousAtakhan", "completionCount": 0, "completedFirst": False},
        ],
    }
    m = _macro_for_team(team_state, 1800)
    assert m["firstBlood"] is True
    assert m["firstTower"] is True
    assert m["firstDragon"] is True
    assert m["firstDragonType"] == "Infernal"
    assert m["dragons"] == 3
    assert m["grubs"] == 3
    assert m["heralds"] == 1
    assert m["barons"] == 1
    assert m["towers"] == 8
    assert m["visionPm"] == 9.5
    assert m["goldDiff"] == 4200


def test_macro_falls_back_to_vision_score_when_pm_missing():
    m = _macro_for_team({"firstKill": False, "visionScore": 180, "objectives": []}, 1800)
    assert m["visionPm"] == 6.0
    assert m["firstDragon"] is False
    assert m["firstDragonType"] is None


def test_timeline_assigns_first_events_inside_window():
    start = datetime(2026, 1, 1, 10, 0, tzinfo=timezone.utc)
    end = datetime(2026, 1, 1, 11, 0, tzinfo=timezone.utc)
    events = [
        {"occurredAt": "2026-01-01T10:07:00Z", "category": "tower", "side": "blue", "label": "tower"},
        {"occurredAt": "2026-01-01T10:09:00Z", "category": "tower", "side": "red", "label": "tower"},
        {"occurredAt": "2026-01-01T09:59:00Z", "category": "dragon", "side": "red", "label": "drake"},
        {"occurredAt": "2026-01-01T11:05:00Z", "category": "baron", "side": "blue", "label": "baron"},
        {"occurredAt": "2026-01-01T10:12:00Z", "category": "dragon", "side": "red", "label": "drake"},
    ]
    out = _timeline_for_game(events, start, end)
    assert out["tower"] == {"sec": 420, "side": "blue", "label": "tower"}
    assert out["dragon"] == {"sec": 720, "side": "red", "label": "drake"}
    assert "baron" not in out


def test_role_mapping_covers_every_lol_champion():
    from skydraft.roles import _EXPLICIT

    assert len(_EXPLICIT) >= 155
    assert role_for("Yunara") == "ADC"
    assert role_for("Graves") == "Jungle"
    assert set(_EXPLICIT.values()) <= set(ROLE_ORDER)
