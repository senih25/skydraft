# AI Showcase — How AI and PyCharm built SkyDraft

*Bonus Prize: Best AI-Powered Workflow Story — SkyDraft, Cloud9 x JetBrains: Sky's The Limit Hackathon 2026.*

**Demo video:** https://youtu.be/BwS8U_dr4o8 · **Live demo:** https://senih25.github.io/skydraft/ · **Code:** https://github.com/senih25/skydraft

## Honest tool disclosure

**Timeline matters here, so it is stated plainly:**

- **Original build (submitted 29 Dec 2026):** PyCharm Community 2025.3 (build PY-253.28294.336) was the IDE used for project setup, run configurations and headless inspection. The AI coding agent was OpenBot (a DeepSeek-family model) in the local workspace, directed by the project owner. JetBrains Junie and JetBrains Air were **not** used during that first build.
- **Post-submission hardening (30 Dec 2026, before the final deadline):** the Cloud9 x JetBrains hackathon codes were redeemed on the student JetBrains Account for All Products Pack and JetBrains AI Ultimate (2 months, no payment method stored). **Junie CLI 26.12.2** was then used in headless JSON mode (model `gemini-3-flash-preview`, logged in with the JetBrains Account) to review the Best-of-5 boundary and browser-persistence changes. Its review flagged two real gaps: the series did not stop when a team reached 3 wins, and the localStorage restore validated arrays but not action objects. Both were fixed; see [Post-submission hardening](#post-submission-hardening-with-junie-cli-30-dec-2026). **JetBrains Air was not used.**

## The challenge

Build a complete, working Category 2 coaching platform in one focused build window:

1. Ingest 745 zstd-compressed GRID event feeds (356 MB compressed) without ever committing or redistributing the data.
2. Derive draft actions (10 bans + 10 picks), Fearless prior-pick ledgers, first-objective flags and vision/gold context from partial and full GRID states.
3. Train a live win-probability model that actually beats a baseline out of sample.
4. Ship a polished React/TypeScript product with a working Fearless Draft organizer, responsive layout and clear evidence behind every claim.
5. Produce a public compliant demo (synthetic data), tests, documentation, a scouting report and a silent demo video.

## How the work was split

| Phase | AI agent did | PyCharm / human did |
|---|---|---|
| Data archaeology | Read GRID `README.md` and `AGENTS.md`, inspected feed envelopes, found `draftActions`, final `seriesState` fields and objective `completedFirst` flags, verified 20-action draft order on real games | Human set the license boundary: raw data outside repo, `data/` gitignored, synthetic demo for public pages |
| Pipeline | Wrote `skydraft/ingest.py` (stream zstd, merge full states, Fearless ledger, timeline, macro), `model.py`, `demo.py`, `report.py` | PyCharm inspection profile + `inspect.bat` run headlessly; `.idea/` run configurations for pytest, ingest, server committed |
| Product UI | Wrote `web/src/lib/draft.ts` with the Fearless engine, `data.ts` aggregations/insights, five React pages and ~1,500 lines of CSS; self-hosted fonts | Human set product direction: no voiceover, evidence next to every claim, coach-first plain language |
| Validation | Wrote and ran 10 pytest tests and 11 vitest tests (13 after the post-submission hardening); drove Playwright Chromium through all pages at 1440/1280/390 px; caught layout overflow and a role-assignment bug | PyCharm inspections found Python/JS/CSS hygiene items that were fixed before submission; Junie CLI reviewed the late Best-of-5/persistence change |
| Launch assets | Generated `SCOUTING_REPORT.md` from real GRID aggregates, built the synthetic Pages dataset, recorded a scripted silent demo with Playwright + ffmpeg | Owner reviewed the scorecard, account usage and approved public submission |

Total: **8 Python files (~2,100 lines) and 15 web source files (~5,650 lines)** including tests and styling.

## Three moments where AI sped things up — and where the checks mattered

### 1. The model was worse than a coin flip; the check caught it

The first champion-only logistic regression scored **50.0%** on the temporal holdout against a **56.5%** majority baseline, with log loss **0.719** vs 0.685. That would have shipped a “live win rate” that was worse than saying “blue side wins more”.

The fix was not more complexity: compute team Elo chronologically **before** each game (so no leakage), then add `(Elo_blue − Elo_red)/400` as a feature and regularize champion coefficients harder (λ=30). The holdout jumped to **65.6% accuracy / 0.630 log loss**, and 5-fold CV reached **63.9% / 0.636**. Calibration now tracks observed rates in every bin (e.g. 70–100% predicted 78.8%, actual 76.9%). The rejected model and the fix are documented in `METHODOLOGY.md` instead of hidden.

### 2. Auto-complete produced an illegal-looking roster; the test caught it

The first “Auto-complete” loop ranked available champions by historical frequency only. It filled the blue side with two top laners and assigned the second top laner to the jungler’s roster slot (e.g. Gnar → Blaber). No rule was broken, but a coach would immediately see the composition was nonsense. The loop now computes `missingRole()` for the picking side and prefers candidates for that role before frequency. Verified composition after the fix: K'Sante (Top), Jarvan IV (Jungle), Corki (Mid), Ashe (ADC), Nautilus (Support), each mapped to the correct C9 player.

### 3. A 684 px panel on a 390 px phone; the browser audit caught it

At a 390 px viewport the Scout Report page had horizontal scroll (`scrollWidth = 684`). The cause was CSS Grid children defaulting to `min-width: auto` around a wide data table. Adding `min-width: 0` to grid children and letting ban evidence wrap fixed it; the audit now reports `scrollWidth == innerWidth` on all five pages at 1440, 1280 and 390 px, with zero console errors.

## Where PyCharm earned its place

- **Headless code inspection:** `bin/inspect.bat <project> .idea/inspectionProfiles/Project_Default.xml docs/evidence/pycharm-inspection -v2` was executed against the whole project (Python, TypeScript/React, CSS, HTML). Raw XML is committed under `docs/evidence/pycharm-inspection/`; the readable summary is `docs/evidence/pycharm-inspection.txt`.
- **Findings were triaged, not ignored:** the inspection flagged unused imports/constants, an unused demo variable, an unbound-variable risk in `ingest.py`, and shadowed names — all cleaned up before submission. Remaining items are CSS style notices (float px values, generic font fallbacks, CSS custom properties supplied from React inline styles), the expected headless “no Python interpreter” notice, and a transitive `picomatch` advisory reported by PyCharm’s dependency checker.
- **Recoverable tooling failure:** an inspection run hung after a Python SDK attempt and, when killed, left a corrupted PyCharm index cache. Clearing the IDE cache folders (`%LOCALAPPDATA%\JetBrains\PyCharm2025.3\index` and `caches`) and rerunning produced a clean inspection in one pass. The lesson is in the workflow: never trust a hung tool run; reset its cache and verify the artifact count.
- **Run configurations committed:** `pytest`, `Ingest GRID data` and `SkyDraft Server` configurations live in `.idea/runConfigurations/`, so a judge or teammate can open the project in PyCharm and run the same commands from the IDE.

## Human-in-the-loop decisions

The AI did not decide the boundary conditions. The project owner:

- chose the category and constrained the submission to **no original voiceover**;
- required that official GRID data **never** be committed or uploaded, and that the public site show synthetic, clearly labelled data;
- prohibited paid services, account-setting changes and spam;
- reviewed the model metrics, test runs and final Devpost answers before the submission was sent.

## Post-submission hardening with Junie CLI (30 Dec 2026)

After the Devpost submission was already complete (5/5 steps, 14 days before the final deadline), the draft engine was hardened for real Best-of-5 use:

- Added a hard `MAX_GAMES = 5` guard in `advanceGame` so a Game 5 draft cannot open a Game 6, plus an `isSeriesComplete` helper.
- Added local-only draft persistence (`localStorage`, key `skydraft.series.v1`) so a refresh does not lose an in-progress series; restore validates every action and prior-game entry and falls back to a fresh draft on malformed storage.
- Ended the series early when either side reaches 3 wins, and showed a series-complete banner instead of a lock button.
- Extended Vitest from 11 to 13 tests (Bo5 boundary, 40 Fearless bans retained in Game 5) and verified the full flow in headless Chromium: Game 1→2 ledger, reload restore, Game 5 end, 3-0 early end and corrupt-storage recovery.

**What Junie actually contributed:** in a read-only headless review it confirmed the Game 5/6 boundary and caught that (a) a 3-0 score did not end the series, (b) stored action objects were not shape-validated, and (c) Game 5 picks do not enter `priorGames` (correct for a Best-of-5, since no Game 6 exists). The first two findings were fixed and re-tested; the third was kept as designed. This is a small, honest late-stage usage, not a claim that Junie built the original project.

## Reproduce the checks

```bash
python -m pytest -q                              # 10 passed
cd web && npm test                               # 13 passed
cd web && npx tsc -b && npm run build            # clean production build
# inspect with PyCharm:
#   <PyCharm>/bin/inspect.bat <project> .idea/inspectionProfiles/Project_Default.xml <outdir> -v2
```

**What a judge should take away:** AI compressed the implementation and QA time for a full data pipeline, prediction model, interactive product and documentation; PyCharm inspections, executable tests and Playwright layout checks kept the result honest. The rejected model, the roster bug and the mobile overflow are part of the story because they show the workflow catching mistakes instead of hiding them.
