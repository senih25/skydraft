# SkyDraft — Methodology

This document explains how every number in SkyDraft is produced, how the live win lean is validated, and where the approach stops being reliable. Raw GRID data is never committed; this document contains only methods, aggregate counts and validation results.

## 1. Data source and ingestion

**Source:** official GRID League of Legends esports data, obtained from Cloud9's public starter repository (`cloud9esports/stl-hackathon-2026-grid-starter`) and used locally under the hackathon license.

**Corpus snapshot (local build, generated 2026-12-28):**

| Item | Count |
|---|---:|
| Valid LoL series (finished series, `session_valid = true` games) | 728 |
| Valid finished games | 1,697 |
| Teams | 44 |
| Champions observed | 156 |
| Patches | 28 (15.1 → 16.17) |
| Date range | 2025-01-15 → 2026-10-13 |
| Games missing a final full state | 0 |
| Game 2+ games with a repeated prior pick (Fearless violation) | **0** |

**Pipeline (`skydraft.ingest`):**

1. **Index metadata first.** `meta/games.csv` gives each game's series, game number, patch, teams, sides, winner, session and `session_valid`. Only `title = lol`, `finished = true`, `session_valid = true` rows are kept; duplicates across sessions are resolved by keeping the highest session per `game_id`. `meta/rosters.csv` maps `(game_id, team_id, character_name) → player`.
2. **Stream every series feed** (`lol/events_{seriesId}_grid.jsonl.zst`) line by line with `compression.zstd.open`. Files are never decompressed to disk and the raw corpus stays outside the project folder.
3. **Merge final full states.** Whenever an event has `includesFullState: true`, the `seriesState.games[]` entries are kept; later full states overwrite earlier ones by game id. From the final state per game we read `draftActions` (20 actions: 10 bans + 10 picks), team `objectives`, `firstKill`, `structuresDestroyed`, `kills`, `deaths`, `totalMoneyEarned`, `moneyDifference`, and `visionScorePerMinute` / `visionScore`. Partial `seriesStateDelta` payloads are not treated as final results.
4. **First-objective timeline.** While streaming, events of type `*-destroyed-tower`, `*-completed-slayVoidGrub`, `*-completed-slayRiftHerald`, `*-completed-slay*Drake`, `*-completed-slayBaron` and `*-completed-slayVoraciousAtakhan` are collected with their `occurredAt` and side, then assigned to a game's time window (`startedAt` to next game's `startedAt`, or `startedAt + duration + 5 min` for the last game). These timestamps populate the optional `timeline` object.
5. **Fearless ledger.** Games in a series are ordered by game number. Before each game, the running set of champions picked in earlier games is stored as `fearless`. **Validation:** after ingesting all 1,697 games, zero Game 2+ games contain a pick from that game's `fearless` set. This confirms the corpus follows Fearless Draft and lets the organizer reuse the exact ledger semantics.
6. **Macro flags.** For each team-side: `firstBlood = firstKill`; `firstTower = objectives[destroyTower].completedFirst`; `firstDragon` = any `slay*Drake`/`slay*Dragon` objective with `completedFirst = true` (with its type); `firstHerald`, `firstBaron`, `firstAtakhan` analogously; counts are `completionCount` sums (`dragons`, `grubs`, `heralds`, `barons`, `atakhans`, `towers`). Vision per minute uses `visionScorePerMinute`, falling back to `visionScore / (durationSeconds / 60)` if missing.
7. **Aggregate outputs.** `data/dataset.json` (local only, gitignored) holds compact per-game records, per-series records, team summaries, champion summaries and model weights/metrics. No raw event feed is copied into it.

### Why the scans are cached

The first ingest scans ~356 MB of zstd-compressed LoL feeds (~3 minutes). A trimmed scan cache (`data/_scan_cache.json`, gitignored) stores only the compact per-game draft actions, team objective/vision fields and first-objective events so re-running aggregation/model fitting takes a few seconds. Deleting the cache triggers a clean rescan.

## 2. Scouting metrics

All scouting figures are computed from the selected window (`2026` = games from 2026-01-01 onward; `All` = 2025-2026) and the selected opponent.

| Metric | Definition |
|---|---|
| Pick % | Opponent's picks of champion ÷ opponent's games in window |
| Win rate with champion | Games won when opponent picked champion ÷ picks (small samples are noisy) |
| First picks | Picks made at draft action sequence 7 or 8 (the first pick of each side) |
| Respect (banned by opponent) | Times the opposing team banned the champion against this opponent (all games) |
| Swing | Win rate with champion − win rate in games where the opponent did not pick it (observational) |
| Ban priority (0–100) | `pick_rate × smoothed_win_rate × (1 + 0.35 × first_pick_rate) × 100`, requiring ≥3 picks; `smoothed_win_rate = (wins + 2.5) / (picks + 5)` (five pseudo-games at 50%) |
| Fearless removals | `len(game.fearless)` = unique champions picked in earlier games of the same series |
| First objective rate | Share of team games where the team has `completedFirst` for the objective |
| League average | Mean across all team-side rows (2 × games) in the selected window |
| Percentile | Rank of a team's window average among teams with ≥20 games in the dataset (0–100, ties split) |

**Role mapping:** each of the 155 LoL champions in `characters.csv` has one primary role (`skydraft/roles.py`) used for draft filtering, roster role-need hints and display. Flex picks keep their most common professional role. This is a display/filter simplification, not a claim about every possible assignment.

**Fearless Draft ordering:** the 20-slot order in `web/src/lib/draft.ts` was checked against every complete 20-action draft in the corpus:

```text
Bans 1-6:  Blue, Red, Blue, Red, Blue, Red
Picks 1-6: Blue, Red, Red, Blue, Blue, Red
Bans 7-10: Red, Blue, Red, Blue
Picks 7-10: Red, Blue, Blue, Red
```

## 3. Live win lean model

**Model (`skydraft.model`):** Elo prior plus L2-regularized additive logistic regression on champion picks.

```text
logit P(blue wins) = b0 + b_Elo × (Elo_blue − Elo_red)/400 + Σ_{blue picks} w_c − Σ_{red picks} w_c
```

- `b0` is the blue-side intercept, unpenalized.
- Team Elo: initial 1500, K=32, updated chronologically after each game with the standard logistic expected score. For training rows the **pre-game** Elo difference is used, so no future result leaks into features.
- Champion coefficients `w_c`: one per champion seen in picks (154 in the real dataset), L2 penalty λ=30, fitted by Newton/IRLS on all 1,697 full drafts. The Elo coefficient gets a light penalty (0.1).
- Intercept and weights on real data: `b0 = 0.18405`, `b_Elo = 2.37979`. Largest coefficients by absolute value include Corki −0.247, Jhin −0.221, Taliyah +0.201, K'Sante −0.179, Smolder −0.177.
- During a draft: `P(blue)` is computed from the same equation using the current team Elo ratings and picks placed so far. **Partial drafts are provisional leans, not full forecasts.** Once all 10 picks are present it is the full-draft lean.
- The UI shows the C9 probability by flipping `1 − P(blue)` when C9 is on red side. Picks don't include bans in the probability, by design: bans affect the available pool, while the model scores the picks that actually enter the game.

### Validation (real dataset, sorted chronologically)

| Evaluation | SkyDraft | Baseline |
|---|---:|---:|
| **Temporal holdout** — train earliest 80% (1,357 games), test latest 20% (340 games) accuracy | **65.6%** | 56.5% majority class |
| Temporal holdout log loss | **0.630** | 0.685 base-rate log loss |
| **5-fold stratified CV** accuracy (out-of-fold, all 1,697 games) | **63.9%** | — |
| 5-fold CV log loss | **0.636** | 0.692 base-rate log loss |
| Training accuracy (reference only) | 67.2% | — |
| Blue-side base win rate in corpus | 52.7% | — |

**Out-of-fold calibration:**

| Predicted bin | n | Mean predicted | Actual blue win rate |
|---|---:|---:|---:|
| 0–40% | 419 | 29.0% | 31.0% |
| 40–50% | 331 | 45.3% | 45.3% |
| 50–60% | 345 | 55.0% | 54.5% |
| 60–70% | 291 | 64.6% | 64.3% |
| 70–100% | 311 | 78.8% | 76.9% |

The bins track observed frequencies closely, so the number can be read as an approximate rate in this dataset (subject to the limits below).

### What the model deliberately does not include

- Player identity or form, champion synergies/counter-picks, ban-phase value, patch-specific interactions, or in-game macro execution.
- Therefore champion coefficients are **“picked more often by winners in 2025-2026”**, not an isolated causal tier list. The coefficient table is included in the Methodology page so coaches can audit what moves the number.

## 4. Reproduction

```bash
# 1) build the local aggregate dataset from a GRID starter clone placed at ../stl-hackathon-2026-grid-starter
python -m skydraft.ingest --grid-dir ../stl-hackathon-2026-grid-starter --out data/dataset.json

# 2) regenerate this repo's real-data scouting report
python -m skydraft.report --data data/dataset.json --out docs/SCOUTING_REPORT.md --window 2026

# 3) tests
python -m pytest -q          # 10 tests
cd web && npm test           # 13 tests
cd web && npm run build      # TypeScript + Vite production build

# 4) serve the full build locally
python -m skydraft.server --port 8765
```

The public GitHub Pages build uses `python -m skydraft.demo --out web/public/data/dataset.json` followed by `npm run build`; the demo dataset is synthetic, deterministic (seed 20261228), uses the same schema, and is labelled as demo in the app.

## 5. Limits, bias and honest reading

1. **Observational signals only.** Pick/ban frequencies and win-rate splits describe historical correlation. A champion with 80% win rate in 10 picks has wide uncertainty; the shrinkage in ban priority reduces but does not remove that noise.
2. **Small late-series samples.** Game 1 has the largest sample (e.g. 20 LYON games in 2026); Game 5 has only a handful across the dataset. The UI shows game counts and warns on small samples; empty cells show “—”.
3. **Era and roster drift.** 2025 and 2026 differ in patches and rosters. The 2026 window is the current-season read; “All” adds sample size but mixes older meta.
4. **Partial draft probabilities.** Before 10 picks are placed, the number leans heavily on the Elo prior; it should not be read as a finished-draft forecast. The UI labels it `PROVISIONAL · x/10 PICKS`.
5. **Elo is not a full team-strength model.** It uses only game wins, ignores roster changes and cross-region schedule strength; it is good enough as a prior, not a ranking authority.
6. **Synthetic public demo.** Numbers on GitHub Pages are generated and flagged; the real GRID aggregates and screenshots/video are from the local build. Do not cite demo numbers as esports facts.
7. **License boundary.** Do not redistribute `data/dataset.json`, GRID feeds or derived exports outside the hackathon/team context. The repo intentionally excludes them and includes only aggregate conclusions and synthetic data.

## 6. Tooling evidence

- **PyCharm Community 2025.3** (build PY-253.28294.336): headless inspection with the SkyDraft profile via `bin/inspect.bat`; raw XML reports in `docs/evidence/pycharm-inspection/`, readable summary in `docs/evidence/pycharm-inspection.txt`. Findings are style/unused-code hints plus CSS stylistic notices and the expected missing-SDK notice in headless mode; no unresolved-reference or syntax errors in `skydraft/`. `.idea/` with run configurations is committed.
- **Tests actually run:** `pytest`: 10 passed; `vitest`: 13 passed; `tsc -b && vite build`: passed; Playwright browser audit: no console errors, no horizontal overflow at 1440/1280/390 px; Draft Room auto-complete → lock & advance → Game 2 prior pick rejected, reload persistence, Game 5 boundary and 3-win series end verified.
- **AI assistance:** disclosed in [AI_SHOWCASE.md](AI_SHOWCASE.md) — the original build paired PyCharm Community 2025.3 with OpenBot (DeepSeek-family model), not JetBrains Junie or Air. After the initial submission, JetBrains AI Ultimate/All Products Pack were activated and Junie CLI 26.12.2 performed a headless review of the Best-of-5 and local-persistence hardening.
