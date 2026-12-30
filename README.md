# SkyDraft — Fearless Draft Command Center

**Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — Category 2 (LoL): Macro Scouting & Draft Management System**

> Scout the draft. Own the series.

SkyDraft turns official GRID League of Legends match data into a coach-ready preparation surface: opponent pick/ban tendencies with sample sizes, a Fearless Draft organizer that carries every pick into the next game's global ban pool, macro context for early objectives, and a transparent live win lean built from team Elo and additive champion coefficients.

| Link | |
|---|---|
| **Devpost submission** | https://devpost.com/software/skydraft-fearless-draft-command-center |
| **Live demo** (synthetic dataset) | https://senih25.github.io/skydraft/ |
| **Demo video** (YouTube, under 3 min, no voiceover) | https://youtu.be/BwS8U_dr4o8 |
| **Real-data scouting report** (aggregated findings) | [docs/SCOUTING_REPORT.md](docs/SCOUTING_REPORT.md) |
| **Methodology** | [METHODOLOGY.md](METHODOLOGY.md) |
| **AI workflow story** (bonus prize) | [AI_SHOWCASE.md](AI_SHOWCASE.md) |
| **PyCharm inspection evidence** | [docs/evidence/pycharm-inspection.txt](docs/evidence/pycharm-inspection.txt) |

![SkyDraft Command Center](docs/screenshots/command-center.png)

---

## The problem

A League of Legends coach preparing for a Fearless Draft series has to reconcile three moving targets at once:

1. **Draft tendencies** — what the opponent picks, bans and first-picks, by side and game number, and how strong the sample actually is.
2. **Fearless Draft pool pressure** — every champion picked in Game 1 is globally banned for the rest of the series. By Game 3, 20 champions are gone; by Game 5, 40 are gone. Spreadsheets do not enforce that ledger while you are on the clock.
3. **Macro context** — first Blood / Tower / Dragon / Herald / Baron rates, vision and gold profile that determine which early objective to attack.

SkyDraft puts all three on one screen, every number carrying its sample size. The Draft Room rejects any champion that was picked earlier in the series or already used in the current game, and updates a **provisional** win lean as picks land.

## What is in the build

| Surface | What a coach gets |
|---|---|
| **Command Center** | Match-prep dossier: auto-generated scout brief (ban priority, Fearless pressure, macro lever, side edge), model prior for C9 on blue/red, macro fingerprint vs league average, recent series form and head-to-head. |
| **Fearless Draft Room** | Full 20-slot LoL draft organizer (10 bans + 10 picks) with the standard pro order verified against all 1,697 GRID games. Fearless ledger carries picks across games; pool counter shows full / removed / available; role-need hint, search, role filters, opponent tendency suggestions, undo/reset, auto-complete, plain-text export, and a live win lean with an additive breakdown. A Best-of-5 series ends at Game 5 or when a team reaches 3 wins, and the in-progress series is saved locally in the browser so a refresh does not lose the draft. |
| **Scout Report** | Opponent champion pool table (picks, pick %, W–L, win rate, first picks, respect bans, swing), ban priority board with transparent score, game-by-game Fearless shift and pool pressure, and three data-backed counter cards. |
| **Macro Lab** | Radar fingerprint, six percentile-backed metric cards, 14-row objective control matrix, and recent-game objective log. |
| **Methodology** | Dataset snapshot, leak-free model validation, calibration chart, coefficient contribution table, pipeline steps, license notes, limits and JetBrains tooling evidence. |

### 60-second judge tour (public synthetic demo)

1. Open https://senih25.github.io/skydraft/ — the top bar, sidebar and banner all mark the data as **Synthetic demo**.
2. **Command Center:** read the auto-generated scout brief and the macro fingerprint against the league baseline.
3. **Draft Room:** lock a game, advance to Game 2, and try to pick a champion already picked in Game 1 — the Fearless ledger rejects it.
4. **Scout Report:** inspect the ban-priority board and sample sizes; then try the counter cards.
5. **Macro Lab → Methodology:** see the objective matrix, model validation and calibration, and the limits of each claim.
6. **Video (2:32, silent, captioned):** https://youtu.be/BwS8U_dr4o8 — shows the local GRID-powered build, because the licence allows only aggregates and a synthetic demo in public.

![Fearless ledger blocks a Game 1 pick in Game 2](docs/demo/fearless-ledger-rejection.gif)

*GIF from the public synthetic demo: auto-complete Game 1, lock it, and the Game 2 Fearless ledger removes all 10 picks from the pool. Searching a Game 1 pick (Urgot) returns no available champion.*

### Screenshots (local build with official GRID data)

| Draft Room | Scout Report |
|---|---|
| ![Fearless Draft Room](docs/screenshots/draft-room.png) | ![Scout Report](docs/screenshots/scout-report.png) |

| Macro Lab | Methodology |
|---|---|
| ![Macro Lab](docs/screenshots/macro-lab.png) | ![Methodology](docs/screenshots/methodology.png) |

## Data used (local full build)

The full build ran on the official GRID starter repository (`cloud9esports/stl-hackathon-2026-grid-starter`):

- **728** valid LoL series · **1,697** valid finished games · **44** teams · **156** champions observed · **28** patches · **2025-01-15 → 2026-10-13**
- Cloud9 Kia: **142 games / 53 series**; Cloud9's opponents include LYON, FlyQuest, Team Liquid Alienware, Shopify Rebellion and the wider LCS/LCK/LEC/LTA corpus.
- Draft actions: 20 per complete game (10 bans + 10 picks). Every Game 2+ pick in the corpus respected the Fearless ledger (**0 repeat picks**).
- Macro: first Blood / Tower / Dragon / Herald / Baron / Atakhan flags and counts, dragons, grubs, towers, kills, deaths, vision per minute and final gold difference from GRID final full states.

### License compliance (important)

GRID data is proprietary and licensed **only for building the hackathon project**; redistribution and derived datasets outside the local machine are not allowed. Therefore:

- `data/` (including `data/dataset.json` and the scan cache) is **gitignored** and never committed. Raw `.zst` feeds live in a separate clone (`../stl-hackathon-2026-grid-starter`), also outside the repo.
- The public GitHub Pages build ships a **synthetic dataset** generated by `python -m skydraft.demo`, with the same schema. It is labelled *Synthetic demo* in the top bar, side bar and a persistent banner. Its numbers are illustrative and are not real match results.
- The repo contains code, documentation, synthetic demo data, aggregated scouting conclusions (`docs/SCOUTING_REPORT.md`) and screenshots/video captured from the local GRID-powered build. Showing results, charts and demos to judges is permitted by the GRID license.

## Quickstart

### Prerequisites

- Python 3.14+ (uses the stdlib `compression.zstd` module) and `numpy`
- Node.js 20+ and npm
- (Full GRID build only) a local clone of the official GRID starter repo placed next to this project:
  `../stl-hackathon-2026-grid-starter`

### 1. Python environment and tests

```bash
python -m pip install -r requirements.txt
python -m pytest -q            # 10 passed (pipeline, demo schema, Fearless rules, model, helpers)
```

### 2. Build the web app

```bash
cd web
npm install
npm test                       # 13 passed (Fearless draft engine: order, bans, carry-over, resets, Best-of-5 boundary)
npm run build                  # outputs web/dist (includes the synthetic demo dataset)
cd ..
```

### 3. Run the public demo locally (synthetic data)

```bash
python -m skydraft.server --port 8765 --demo
# open http://127.0.0.1:8765/
```

### 4. Run the full GRID-powered build

```bash
# one-time: build the local aggregate dataset (~3 min first run; cached afterwards)
python -m skydraft.ingest --grid-dir ../stl-hackathon-2026-grid-starter --out data/dataset.json

# serve web/dist with /data/dataset.json overridden by the real aggregates
python -m skydraft.server --port 8765
# open http://127.0.0.1:8765/  → top bar reads "GRID official"
```

### 5. Regenerate the public synthetic demo (optional)

```bash
python -m skydraft.demo --out web/public/data/dataset.json
cd web && npm run build
```

### 6. Regenerate the scouting report (real data, optional)

```bash
python -m skydraft.report --data data/dataset.json --out docs/SCOUTING_REPORT.md --window 2026
```

## Architecture

```mermaid
flowchart LR
  G["GRID starter clone<br/>(lol/*.zst + meta/*.csv)<br/>outside repo, gitignored"] --> I["skydraft.ingest<br/>stream zstd feeds<br/>merge final full states"]
  I --> D["data/dataset.json<br/>local aggregate extract<br/>(gitignored)"]
  D --> R["skydraft.report<br/>SCOUTING_REPORT.md"]
  D --> S["skydraft.server<br/>/data/dataset.json override"]
  M["skydraft.model<br/>Elo + L2 logistic"] --> D
  DEMO["skydraft.demo<br/>synthetic schema-identical data"] --> P["web/public/data/dataset.json<br/>(committed, labelled demo)"]
  P --> B["Vite + React + TypeScript build"]
  B --> S
  B --> GH["GitHub Pages<br/>(synthetic demo)"]
  S --> U["Browser — Command Center / Draft Room / Scout Report / Macro Lab / Methodology"]
```

- **No backend compute at runtime:** the Python pipeline precomputes aggregates and model coefficients; the browser only filters/aggregates game rows and runs the draft engine + sigmoid. This keeps the public demo a static site while the local build is fully interactive on real data.
- **One dataset schema** for real and synthetic modes (`meta.synthetic` flag drives labels).

## The live win lean (transparent model)

```text
logit P(blue wins) = 0.184 + 2.380 × (Elo_blue − Elo_red) / 400
                     + Σ w(blue picks) − Σ w(red picks)
```

- Team Elo is updated chronologically **before** each game (K=32), so the temporal holdout is leak-free.
- Champion coefficients are L2-regularized (λ=30) additive log-odds contributions fitted with Newton/IRLS.
- Partial draft = provisional lean (Elo prior + picks already on the board); full draft = final lean.

| Check | SkyDraft | Baseline |
|---|---:|---:|
| Temporal holdout accuracy (last 20%, n=340) | **65.6%** | 56.5% majority |
| Temporal holdout log loss | **0.630** | 0.685 base rate |
| 5-fold CV accuracy (all 1,697 games) | **63.9%** | — |
| 5-fold CV log loss | **0.636** | 0.692 base rate |

Calibration on out-of-fold predictions: 0–40% bin predicted 29.0% vs actual 31.0% (n=419); 70–100% bin predicted 78.8% vs actual 76.9% (n=311). Full table and limits are in [METHODOLOGY.md](METHODOLOGY.md).

## Testing & verification

| Suite | Command | Result |
|---|---|---|
| Python pipeline & demo | `python -m pytest -q` | **10 passed** |
| Fearless draft engine | `cd web && npm test` | **13 passed** |
| Type check + production build | `cd web && npm run build` | **passed** (tsc + Vite, 325 kB JS / 58 kB CSS, fonts self-hosted) |
| Headless browser audit | Playwright Chromium, 1440/1280/390 px | no console errors, no horizontal overflow; Draft Room auto-complete → lock & advance, reload persistence, Game 5 end-of-series and malformed-storage recovery verified |
| PyCharm inspection | `bin/inspect.bat <project> .idea/inspectionProfiles/Project_Default.xml <out> -v2` | completed; raw XML + summary in `docs/evidence/` |

## JetBrains tooling & AI workflow

- **PyCharm Community 2025.3** was installed and used as the project IDE. The committed `.idea/` folder contains run configurations for `pytest`, GRID ingestion and the local server, plus the SkyDraft inspection profile. Headless inspection output and the readable summary are committed under `docs/evidence/pycharm-inspection/` and `docs/evidence/pycharm-inspection.txt`.

- **AI workflow (honest note):** the original build was implemented with an AI coding agent (OpenBot, running a DeepSeek-family model) under human direction, verified with PyCharm Community 2025.3 inspections. JetBrains Junie and JetBrains Air were not used during that first build. After the initial submission, the hackathon's All Products Pack and AI Ultimate licences were activated on the student JetBrains Account, and **Junie CLI 26.12.2** was used in headless mode for a pre-deadline review of the Best-of-5 and local-persistence changes. See [AI_SHOWCASE.md](AI_SHOWCASE.md) for the full timeline and what changed after its review.

## Project structure

```text
skydraft/
├── README.md · METHODOLOGY.md · AI_SHOWCASE.md · LICENSE
├── docs/
│   ├── SCOUTING_REPORT.md            # real GRID aggregates, 2026 window, C9 vs LYON
│   ├── evidence/                     # PyCharm inspection XML + readable summary
│   └── screenshots/                  # screenshots from the local GRID-powered build
├── skydraft/
│   ├── ingest.py                     # stream GRID feeds → aggregate dataset
│   ├── model.py                      # Elo + additive logistic regression
│   ├── demo.py                       # deterministic synthetic dataset generator
│   ├── server.py                     # local server (real data override)
│   ├── report.py                     # real-data scouting report generator
│   └── roles.py                      # primary role map for 155 LoL champions
├── tests/test_pipeline.py            # pytest: schema, Fearless, model, helpers
├── web/
│   ├── src/lib/draft.ts + draft.test.ts   # Fearless draft engine + 13 tests
│   ├── src/lib/data.ts               # filtering, tendencies, macro, probability
│   ├── src/components/               # charts, brand marks, icons
│   ├── src/pages/                    # 5 product surfaces
│   ├── public/data/dataset.json      # synthetic demo dataset (committed)
│   └── dist/                         # production build (gitignored; deployed to Pages)
├── .idea/                            # committed PyCharm project evidence
├── data/                             # real aggregates — gitignored, local only
└── requirements.txt
```

## Design principles

- **Evidence next to every claim.** Every insight card and table row exposes sample size (games, picks, W–L) or is flagged as a small sample.
- **No pretend certainty.** “Ban priority” and “swing” are labelled observational; partial-draft probabilities are labelled provisional; demo data is labelled synthetic everywhere.
- **Accessible & responsive.** Keyboard-focusable controls, visible focus rings, semantic buttons, reduced-motion support, responsive layouts down to 390 px, no horizontal overflow.
- **Self-contained assets.** Fonts (Space Grotesk, Inter, JetBrains Mono) are bundled through `@fontsource-variable`, no external CDN at runtime.

## Credits & third-party

- Official esports data: **GRID** via Cloud9's GRID starter repository (used locally under the hackathon license; not redistributed).
- Team and player names are used descriptively for esports analysis. SkyDraft is an independent hackathon project and is not affiliated with or endorsed by Riot Games or Cloud9; no Riot artwork or logos are used.
- Fonts: Space Grotesk, Inter, JetBrains Mono (SIL Open Font License).
- Code license: [MIT](LICENSE).
