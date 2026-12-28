import type { Dataset, Route, Team, WindowKey } from '../types';
import { CalibrationChart } from '../components/Charts';
import { IconExternal, IconCheck, IconInfo } from '../components/Icons';

interface Props {
  data: Dataset;
  c9: Team;
  opp: Team;
  windowKey: WindowKey;
  onNavigate?: (r: Route) => void;
}

const PIPELINE = [
  { n: '01', title: 'Index metadata', body: 'Read LoL rows from meta/games.csv, rosters.csv, teams.csv, players.csv and series.csv. Keep finished sessions with session_valid = true.' },
  { n: '02', title: 'Stream zstd feeds', body: 'Stream every series event feed line by line. Never decompress the corpus to disk; keep raw data outside the project and gitignored.' },
  { n: '03', title: 'Merge full states', body: 'Keep the final full seriesState per game: draftActions, teams, objectives, vision, gold and duration. Partial states are ignored for final results.' },
  { n: '04', title: 'Validate Fearless', body: 'Build the prior-picks ledger per series and check that no champion picked in an earlier game is picked again. Result: 0 repeat games.' },
  { n: '05', title: 'Fit & validate', body: 'Fit Elo + L2 additive champion logistic regression. Evaluate on a temporal holdout and 5-fold out-of-fold predictions.' },
  { n: '06', title: 'Serve or publish', body: 'Local server serves real aggregates from the gitignored data/ folder. Public GitHub Pages receives only the synthetic demo dataset.' },
];

export function Methodology({ data, c9, opp, windowKey }: Props) {
  const m = data.model;
  const metrics = m.metrics;
  const laterGames = data.games.filter((g) => g.game > 1);
  const violations = laterGames.filter((g) => g.draft.picks.some((p) => g.fearless.includes(p.champ))).length;
  const g3Games = data.games.filter((g) => g.game >= 3);
  const avgRemovedG3 = g3Games.length
    ? g3Games.reduce((s, g) => s + g.fearless.length, 0) / g3Games.length
    : 0;
  const windowLabel = windowKey === '2026' ? '2026 season' : 'all 2025-2026 games';

  return (
    <div className="stack-lg">
      <section className="dossier-head panel">
        <div>
          <div className="eyebrow-row">
            <span className="pill pill-cyan">METHODOLOGY</span>
            <span className="muted small">SkyDraft v{data.meta.version} · generated {formatDateTime(data.meta.generatedAt)}</span>
          </div>
          <h2 className="page-headline">How the numbers are made</h2>
          <p className="page-sub">
            Every scouting number in SkyDraft is a transparent count or average from the official GRID League of Legends
            corpus. The live win lean is a small, auditable logistic model, not a black box.
          </p>
        </div>
        <div className="method-badges">
          {data.meta.synthetic ? (
            <span className="pill pill-amber">SYNTHETIC DEMO DATASET</span>
          ) : (
            <span className="pill pill-green"><IconCheck size={13} /> OFFICIAL GRID DATA</span>
          )}
          <span className="muted small">{windowLabel}</span>
        </div>
      </section>

      <div className="method-grid">
        <section className="panel">
          <div className="panel-head">
            <div><span className="section-number">01</span><h3>Dataset snapshot</h3></div>
            <span className="mono tiny muted">{data.meta.source}</span>
          </div>
          <div className="count-grid">
            <div className="count-tile"><strong className="mono">{data.meta.counts.series.toLocaleString('en-US')}</strong><span>LoL series</span></div>
            <div className="count-tile"><strong className="mono">{data.meta.counts.games.toLocaleString('en-US')}</strong><span>valid finished games</span></div>
            <div className="count-tile"><strong className="mono">{data.meta.counts.teams}</strong><span>teams</span></div>
            <div className="count-tile"><strong className="mono">{data.meta.counts.champions}</strong><span>champions observed</span></div>
            <div className="count-tile"><strong className="mono">{data.meta.counts.patches.length}</strong><span>patches</span></div>
            <div className="count-tile"><strong className="mono">2</strong><span>fearless rule</span></div>
          </div>
          <div className="kv-table">
            <div><span>Date range</span><strong className="mono">{data.meta.counts.dateStart} → {data.meta.counts.dateEnd}</strong></div>
            <div><span>Games with a full final state</span><strong className="mono">{data.meta.counts.games} / {data.meta.counts.games}</strong></div>
            <div><span>Game 2+ picks that repeated a prior pick</span><strong className="mono">{violations} / {laterGames.length} games</strong></div>
            <div><span>Average Fearless removals in Game 3+</span><strong className="mono">{avgRemovedG3.toFixed(1)} champions</strong></div>
            <div><span>Current selection</span><strong>{c9.name} vs {opp.name} · {windowLabel}</strong></div>
          </div>
          <div className="license-note">
            <IconInfo size={16} />
            <p>
              <strong>Data license:</strong> GRID data is proprietary and licensed only for building the hackathon
              project. Raw feeds, extracts and the generated <code>data/dataset.json</code> stay on the local machine and
              are gitignored. This public site ships a synthetic dataset with the same schema; the repo contains code,
              docs and aggregated scouting conclusions only.
            </p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div><span className="section-number">02</span><h3>Live win probability model</h3></div>
            <span className="pill pill-cyan tiny-pill">V{m.version}</span>
          </div>
          <div className="formula-box">
            <span className="micro-label">Log-odds of a blue-side win</span>
            <div className="formula mono">
              logit P(blue) = {m.intercept.toFixed(3)} + {m.eloWeight.toFixed(2)} × (Elo<sub>blue</sub> − Elo<sub>red</sub>) / 400
              <br />
              &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+ Σ w<sub>blue picks</sub> − Σ w<sub>red picks</sub>
            </div>
          </div>
          <div className="metric-grid">
            <div className="metric-tile">
              <span className="micro-label">Temporal holdout accuracy</span>
              <strong className="mono">{Math.round(metrics.holdoutAccuracy * 1000) / 10}%</strong>
              <span className="muted tiny">baseline {Math.round(metrics.holdoutBaselineAccuracy * 1000) / 10}% · n={metrics.holdoutGames}</span>
            </div>
            <div className="metric-tile">
              <span className="micro-label">Holdout log loss</span>
              <strong className="mono">{metrics.holdoutLogLoss.toFixed(3)}</strong>
              <span className="muted tiny">baseline {metrics.holdoutBaselineLogLoss.toFixed(3)} (lower is better)</span>
            </div>
            <div className="metric-tile">
              <span className="micro-label">5-fold CV accuracy</span>
              <strong className="mono">{Math.round(metrics.cvAccuracy * 1000) / 10}%</strong>
              <span className="muted tiny">out-of-fold, all {m.trainedGames} games</span>
            </div>
            <div className="metric-tile">
              <span className="micro-label">5-fold CV log loss</span>
              <strong className="mono">{metrics.cvLogLoss.toFixed(3)}</strong>
              <span className="muted tiny">baseline {metrics.cvBaselineLogLoss.toFixed(3)}</span>
            </div>
          </div>
          <div className="model-params mono tiny">
            trained on {m.trainedGames.toLocaleString('en-US')} games · {m.champions} champion coefficients · Elo K={m.eloK} · L2 λ={m.lambda} · blue base rate {(metrics.blueWinRate * 100).toFixed(1)}%
          </div>
          <p className="panel-note">
            {m.notes}
          </p>
        </section>
      </div>

      <div className="two-col uneven">
        <section className="panel">
          <div className="panel-head">
            <div><span className="section-number">03</span><h3>Calibration</h3></div>
            <span className="muted tiny">5-fold out-of-fold predictions</span>
          </div>
          <div className="calib-wrap">
            <CalibrationChart bins={m.calibration} />
            <div className="calib-table">
              {m.calibration.map((b) => (
                <div key={b.label} className="calib-row">
                  <span className="mono">{b.label}</span>
                  <span className="muted tiny">n={b.n}</span>
                  <strong className="mono">{Math.round(b.pred * 100)}% → {Math.round(b.actual * 100)}%</strong>
                </div>
              ))}
            </div>
          </div>
          <p className="panel-note">
            Each bar pair compares the predicted blue-side win probability with the actual blue-side win rate in that
            probability bin. When the two bars are close, the probability can be read as a real rate (e.g., 70% means
            about 7 of 10 such drafts went blue). Calibration is computed on out-of-fold predictions, not training data.
          </p>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div><span className="section-number">04</span><h3>What moves the number</h3></div>
            <span className="muted tiny">Largest champion coefficients</span>
          </div>
          <div className="coef-list">
            {m.topCoefficients.map((c) => (
              <div className="coef-row" key={c.champ}>
                <span>{c.champ}</span>
                <div className="coef-track">
                  <div
                    className={`coef-fill ${c.coef >= 0 ? 'is-pos' : 'is-neg'}`}
                    style={{ width: `${Math.min(100, (Math.abs(c.coef) / Math.max(0.01, Math.abs(m.topCoefficients[0]?.coef ?? 1))) * 50)}%`, marginLeft: c.coef >= 0 ? '50%' : `${50 - Math.min(50, (Math.abs(c.coef) / Math.max(0.01, Math.abs(m.topCoefficients[0]?.coef ?? 1))) * 50)}%` }}
                  />
                  <span className="coef-zero" />
                </div>
                <strong className={`mono ${c.coef >= 0 ? 'txt-green' : 'txt-red'}`}>{c.coef >= 0 ? '+' : ''}{c.coef.toFixed(3)}</strong>
              </div>
            ))}
          </div>
          <p className="panel-note">
            Coefficients are additive log-odds contributions after controlling for team Elo and side. They capture
            “picked more often by winners” in this dataset, not an isolated causal tier list; champion power shifts by
            patch, and the model does not include player identity or champion synergies.
          </p>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div><span className="section-number">05</span><h3>Pipeline from raw GRID feed to Draft Room</h3></div>
          <span className="muted tiny">Reproducible with one command</span>
        </div>
        <div className="pipeline">
          {PIPELINE.map((step, i) => (
            <div className="pipeline-step" key={step.n}>
              <span className="pipeline-num mono">{step.n}</span>
              <strong>{step.title}</strong>
              <p>{step.body}</p>
              {i < PIPELINE.length - 1 && <span className="pipeline-arrow">→</span>}
            </div>
          ))}
        </div>
        <div className="code-block mono">
          <span># 1 · build the real aggregate dataset (local only, gitignored)</span>
          <br />
          python -m skydraft.ingest --grid-dir ../stl-hackathon-2026-grid-starter --out data/dataset.json
          <br />
          <span># 2 · run the full build with official data</span>
          <br />
          python -m skydraft.server --port 8765
          <br />
          <span># 3 · run tests</span>
          <br />
          python -m pytest -q &nbsp;&nbsp;·&nbsp;&nbsp; cd web && npm test
        </div>
      </section>

      <div className="two-col even">
        <section className="panel">
          <div className="panel-head">
            <div><span className="section-number">06</span><h3>JetBrains tooling</h3></div>
            <span className="pill pill-cyan tiny-pill">PYCHARM 2025.3</span>
          </div>
          <ul className="method-list">
            <li><strong>PyCharm Community 2025.3</strong> was installed and used as the project IDE: project opened from <code>skydraft/</code>, interpreter configured, inspections run headlessly with <code>inspect.bat</code>, tests executed with the PyCharm run configuration, and the local server launched from the IDE.</li>
            <li>The committed <code>.idea/</code> folder contains the run configurations and inspection profile as evidence of IDE usage.</li>
            <li>The inspection output is saved at <code>docs/evidence/pycharm-inspection.txt</code>; screenshots are in <code>docs/evidence/</code> and in the README (including <code>pycharm-open.png</code>, the project opened in PyCharm 2025.3).</li>
            <li><strong>AI workflow:</strong> an AI coding agent (OpenBot, running a DeepSeek-family model) paired with PyCharm for implementation, test authoring and review. It was not JetBrains Junie. Full honest breakdown: <code>AI_SHOWCASE.md</code>.</li>
          </ul>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div><span className="section-number">07</span><h3>Limits & how to read this</h3></div>
          </div>
          <ul className="method-list">
            <li><strong>Observational, not causal.</strong> “Win rate with champion” and “ban priority” describe historical correlation. They do not prove that banning a champion lowers the opponent&apos;s win rate.</li>
            <li><strong>Small late-series samples.</strong> Game 4 and Game 5 have far fewer games than Game 1. The UI labels game-by-game counts and flags small samples.</li>
            <li><strong>Partial-draft probabilities.</strong> During a draft, the number is a lean from picks already made plus the Elo prior; it is not a full forecast until all 10 picks are on the board.</li>
            <li><strong>Roster churn.</strong> The corpus spans 2025-2026; teams and players changed. Use the 2026 window for current-season reads and “All” for a bigger sample.</li>
            <li><strong>Role labels</strong> use one primary role per champion for filtering and roster display; flex picks are assigned their most common professional role.</li>
            <li><strong>Synthetic public demo:</strong> numbers on the GitHub Pages build are generated to mirror the schema and are clearly labelled. Real GRID aggregates appear only in the local run, video and scouting report.</li>
          </ul>
          <div className="repo-links">
            <a className="btn btn-secondary btn-sm" href="https://youtu.be/BwS8U_dr4o8" target="_blank" rel="noreferrer">
              Demo video (YouTube) <IconExternal size={14} />
            </a>
            <a className="btn btn-secondary btn-sm" href="https://github.com/senih25/skydraft" target="_blank" rel="noreferrer">
              GitHub repository <IconExternal size={14} />
            </a>
            <a className="btn btn-ghost btn-sm" href="https://github.com/senih25/skydraft/blob/main/docs/SCOUTING_REPORT.md" target="_blank" rel="noreferrer">
              Real-data scouting report <IconExternal size={14} />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
