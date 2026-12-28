# SkyDraft scouting report — Cloud9 Kia vs LYON

**Window:** 2026 season · **Prepared:** 2026-12-28 · **Source:** official GRID LoL esports data (local build)  
**Dataset snapshot:** 728 valid series · 1697 valid finished games · 44 teams · 156 champions · 2025-01-15 → 2026-10-13  
**License:** aggregated conclusions only. Raw GRID feeds and derived datasets are not redistributed; this report contains only summary tables and counts for judging.

> Companion build: the public web demo uses a clearly labelled synthetic dataset. Screenshots in this report and the demo video were captured from the local GRID-powered build.

## 1. Matchup snapshot

| Metric | Cloud9 Kia | LYON |
|---|---:|---:|
| Games in window | 78 | 61 |
| Series in window | 27 | 20 |
| Game win rate | 62% (48–30) | 69% (42–19) |
| Blue-side win rate | 76% (26–8) | 64% (27–15) |
| Red-side win rate | 50% (22–22) | 79% (15–4) |
| All-time head-to-head (series) | 7 | 4 |
| All-time head-to-head (games) | 16 | 14 |
| Model Elo (end of corpus) | 1599 | 1704 |

### Recent LYON series

| Date | Event | Opponent | Score | Result |
|---|---|---|---:|---|
| 2026-10-03 | LCS - Split 3 2026 | Cloud9 Kia | 3–1 | W |
| 2026-09-19 | LCS - Split 3 2026 | Cloud9 Kia | 1–3 | L |
| 2026-08-29 | LCS - Split 3 2026 | Cloud9 Kia | 2–0 | W |
| 2026-06-14 | LCS - Split 2 2026 | Team Liquid Alienware | 3–0 | W |
| 2026-06-07 | LCS - Split 2 2026 | Cloud9 Kia | 3–0 | W |
| 2026-05-24 | LCS - Split 2 2026 | Team Liquid Alienware | 3–2 | W |

## 2. Draft tendencies

### LYON champion pool — top picks (2026 season)

| # | Champion | Role | Picks | Pick % | W–L | Win rate | First picks | Opponent bans | Swing |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | Lulu | Support | 11 | 18% | 7–4 | 64% | 0 | 7 | -6% |
| 2 | Yunara | ADC | 11 | 18% | 7–4 | 64% | 6 | 4 | -6% |
| 3 | Rumble | Top | 10 | 16% | 8–2 | 80% | 7 | 3 | +13% |
| 4 | Ryze | Mid | 9 | 15% | 7–2 | 78% | 5 | 5 | +10% |
| 5 | Xin Zhao | Jungle | 9 | 15% | 6–3 | 67% | 1 | 9 | -3% |
| 6 | Wukong | Jungle | 8 | 13% | 5–3 | 62% | 1 | 4 | -7% |
| 7 | Akali | Mid | 7 | 11% | 5–2 | 71% | 0 | 17 | +3% |
| 8 | Gnar | Top | 7 | 11% | 4–3 | 57% | 1 | 7 | -13% |
| 9 | Nocturne | Jungle | 7 | 11% | 4–3 | 57% | 4 | 15 | -13% |
| 10 | Sion | Top | 7 | 11% | 4–3 | 57% | 1 | 1 | -13% |
| 11 | Vi | Jungle | 7 | 11% | 3–4 | 43% | 0 | 3 | -29% |
| 12 | Varus | ADC | 6 | 10% | 6–0 | 100% | 4 | 24 | +35% |

_Swing = team win rate with the champion minus win rate without it (observational; small samples are noisy)._

### Ban priority board

Priority = pick rate × shrunk win rate × first-pick weighting (0–100); shrinkage adds five 50% prior games.

| # | Champion | Role | Picks | Win rate | First picks | Priority | Evidence |
|---:|---|---|---:|---:|---:|---:|---|
| 1 | Rumble | Top | 10 | 80% | 7 | 14 | 8W–2L in 10 picks (16% of team games) |
| 2 | Yunara | ADC | 11 | 64% | 6 | 13 | 7W–4L in 11 picks (18% of team games) |
| 3 | Ryze | Mid | 9 | 78% | 5 | 12 | 7W–2L in 9 picks (15% of team games) |
| 4 | Lulu | Support | 11 | 64% | 0 | 11 | 7W–4L in 11 picks (18% of team games) |
| 5 | Varus | ADC | 6 | 100% | 4 | 9 | 6W–0L in 6 picks (10% of team games) |
| 6 | Xin Zhao | Jungle | 9 | 67% | 1 | 9 | 6W–3L in 9 picks (15% of team games) |

## 3. Fearless Draft shift

| Game | Games | Win rate | Avg. Fearless removals | Most-picked champions |
|---|---:|---:|---:|---|
| G1 | 20 | 60% (12–8) | 0.0 | Azir (6), Xin Zhao (6), Nocturne (5), Ezreal (5) |
| G2 | 20 | 80% (16–4) | 10.0 | Rumble (6), Lulu (5), Nautilus (5), Ryze (4) |
| G3 | 14 | 64% (9–5) | 20.0 | Xin Zhao (3), Wukong (3), Ashe (3), Seraphine (3) |
| G4 | 6 | 67% (4–2) | 30.0 | Ornn (2), Cassiopeia (2), Gnar (2), Ezreal (1) |
| G5 | 1 | 100% (1–0) | 40.0 | Bard (1), Trundle (1), Taliyah (1), Poppy (1) |

- **Game 1 comfort picks:** Azir (6), Xin Zhao (6), Nocturne (5), Ezreal (5), Karma (5)
- **Game 3+ fallback picks:** Sylas (4), Xin Zhao (3), Lulu (3), Cassiopeia (3), Wukong (3)
- **Game 3+ record:** 14W–7L (67%) in 21 games
- **Rule check:** 0 repeat picks across all Game 2+ games in the corpus; every Game 2+ pick was outside the prior-picks ledger.

## 4. Macro context

| Metric | Cloud9 Kia | LYON | League avg | Delta (C9 − LYON) |
|---|---:|---:|---:|---:|
| First Blood | 58% | 61% | 50% | -3 pts |
| First Tower | 58% | 52% | 50% | +5 pts |
| First Dragon | 94% | 82% | 83% | +12 pts |
| First Rift Herald | 62% | 38% | 49% | +24 pts |
| First Baron | 63% | 54% | 49% | +9 pts |
| Dragons / game | 5.64 | 5.18 | 4.81 | +0.46 |
| Void Grubs / game | 1.41 | 1.69 | 1.48 | -0.28 |
| Barons / game | 0.82 | 0.82 | 0.73 | +0.00 |
| Towers / game | 6.77 | 7.20 | 6.02 | -0.43 |
| Deaths / game | 11.12 | 10.26 | 13.43 | +0.85 |
| Vision / min | 9.53 | 9.81 | 9.68 | -0.28 |
| Final gold diff | +3,122 | +4,558 | +0 | -1,436 |

_Averages per game; first-objective rates are the share of games where the team completes the objective first. Final gold difference is end-of-game moneyDifference, not a 15-minute snapshot._

## 5. How to win — data-backed counter points

1. **Take Rumble off the board early.** LYON drafted Rumble in 10 of 61 games (16%) and won 8 of them (80%); 7 were first-pick selections. Evidence: 10 picks, 8W–2L, priority 14/100.
2. **Use the Fearless pool squeeze.** LYON is 60% in Game 1 (20 games) and 67% in Game 3+ (21 games). Their Game 1 comfort pick Azir disappears automatically after it is picked; their most repeated Game 3+ fallback is Sylas (4 picks).
3. **Lean into first rift herald.** C9 wins the opening rift herald in 62% of games versus LYON's 38% (+24%); the league average is 49%. Make that objective the early-game anchor and track whether LYON adjusts its bans or side choice after Game 1.

_Observational, not causal:_ these are historical frequencies; draft context, player form and patch changes can shift them._

## 6. Model validation (live draft win lean)

Model: Elo prior + L2-regularized additive champion logistic regression  
Trained on 1697 full drafts · 154 champion coefficients · Elo K=32.0 · L2 λ=30.0 · intercept=0.18405 · Elo weight=2.37979

| Check | Score | Baseline |
|---|---:|---:|
| Temporal holdout accuracy (n=340) | 65.6% | 56.5% majority |
| Temporal holdout log loss | 0.630 | 0.685 base rate |
| 5-fold CV accuracy (all 1697 games) | 63.9% | — |
| 5-fold CV log loss | 0.636 | 0.692 base rate |

**Calibration (out-of-fold predictions):**

| Predicted bin | n | Mean predicted | Actual blue win rate |
|---|---:|---:|---:|
| 0-40% | 419 | 29.0% | 31.0% |
| 40-50% | 331 | 45.3% | 45.3% |
| 50-60% | 345 | 55.0% | 54.5% |
| 60-70% | 291 | 64.6% | 64.3% |
| 70-100% | 311 | 78.8% | 76.8% |

**Equation:**

```
logit P(blue wins) = intercept + eloWeight × (Elo_blue − Elo_red) / 400
                     + Σ champion coefficients of blue picks
                     − Σ champion coefficients of red picks
```

During a partial draft the probability is a provisional lean from the Elo prior plus picks already made; it is not a full-draft forecast until all 10 picks are on the board.

## 7. Reproducibility & tooling

- **Pipeline:** `python -m skydraft.ingest --grid-dir ../stl-hackathon-2026-grid-starter --out data/dataset.json`
- **Report:** `python -m skydraft.report --data data/dataset.json --out docs/SCOUTING_REPORT.md`
- **Tests:** `python -m pytest -q` (10 passed) · `cd web && npm test` (11 passed)
- **JetBrains tooling:** PyCharm Community 2025.3 was used for headless code inspection (`inspect.bat`, raw XML in `docs/evidence/pycharm-inspection/`, summary in `docs/evidence/pycharm-inspection.txt`) and the committed `.idea/` folder holds run configurations for pytest, ingestion and the local server.
- **Screenshots:** `docs/screenshots/` (command-center.png, draft-room.png, scout-report.png, macro-lab.png, methodology.png)

## 8. Limits

- Observational signals, not causal effects; a ban does not guarantee a win-rate drop.
- Game 4/5 samples are small; cells with no sample are shown as “—”. Game 1 has the largest sample.
- The corpus spans 2025–2026 with roster and patch changes; the 2026 window is the current-season view, “All” adds sample at the cost of older meta.
- Champion coefficients are additive and do not model player identity, synergy or counter-picks; role labels are one primary role per champion for filtering.

