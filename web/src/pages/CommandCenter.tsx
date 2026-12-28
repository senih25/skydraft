import type { Dataset, Route, Team, WindowKey } from '../types';
import {
  MACRO_METRICS,
  draftProbability,
  formatDate,
  formatPercent,
  formatSignedPercent,
  headToHead,
  leagueMacro,
  macroValue,
  teamDraftStats,
  teamMacro,
  teamRating,
} from '../lib/data';
import type { ScoutBriefCard } from '../lib/data';
import { FormPills, TeamMark } from '../components/Brand';
import { ProbabilityBar } from '../components/Charts';
import { IconArrow, IconSpark } from '../components/Icons';

interface Props {
  data: Dataset;
  c9: Team;
  opp: Team;
  windowKey: WindowKey;
  brief: ScoutBriefCard[];
  navigate: (r: Route) => void;
}

const KIND_COLOR: Record<ScoutBriefCard['kind'], string> = {
  ban: '#ffc266',
  fearless: '#55d6ff',
  macro: '#57e3a1',
  side: '#b09cff',
};

export function CommandCenter({ data, c9, opp, windowKey, brief, navigate }: Props) {
  const windowLabel = windowKey === '2026' ? '2026 season' : 'all 2025-2026 games';
  const oppStats = teamDraftStats(data, opp.id, windowKey);
  const c9Stats = teamDraftStats(data, c9.id, windowKey);
  const macroC9 = teamMacro(data, c9.id, windowKey);
  const macroOpp = teamMacro(data, opp.id, windowKey);
  const league = leagueMacro(data, windowKey);
  const h2h = headToHead(data, c9.id, opp.id);

  const blueProb = draftProbability(data.model, c9.id, opp.id, []).pBlue;
  const redProb = 1 - draftProbability(data.model, opp.id, c9.id, []).pBlue;

  const latestMeeting = h2h.meetings[0];
  const last5Opp = opp.recent.slice(-5);
  const last5C9 = c9.recent.slice(-5);

  return (
    <div className="stack-lg">
      <section className="hero-panel">
        <div className="hero-copy">
          <div className="eyebrow-row">
            <span className="pill pill-cyan">
              <IconSpark size={13} /> MATCH PREP DOSSIER
            </span>
            <span className="muted small">
              {oppStats.games} {opp.name} games · {windowLabel}
            </span>
          </div>
          <h2 className="hero-title">
            {opp.name}&apos;s draft, decoded
            <span className="hero-accent"> before the first ban.</span>
          </h2>
          <p className="hero-sub">
            A single preparation surface for Cloud9 Kia coaches: opponent pick/ban tendencies, Fearless Draft pool
            pressure and early-objective context, each backed by the exact sample size behind it.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={() => navigate('draft')}>
              Start Draft Room <IconArrow size={17} />
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('scout')}>
              Open Scout Report
            </button>
          </div>
          <div className="hero-meta">
            <div>
              <span className="micro-label">Cloud9 Kia form</span>
              <div className="hero-form-row">
                <FormPills form={last5C9.map((r) => r.won)} />
                <span className="muted small">{Math.round(c9.winRate * 100)}% all-time in dataset</span>
              </div>
            </div>
            <div className="hero-divider" />
            <div>
              <span className="micro-label">{opp.name} form</span>
              <div className="hero-form-row">
                <FormPills form={last5Opp.map((r) => r.won)} />
                <span className="muted small">{formatPercent(oppStats.winRate)} in {windowKey === '2026' ? '2026' : 'window'}</span>
              </div>
            </div>
          </div>
        </div>

        <aside className="match-card">
          <div className="match-card-top">
            <span className="micro-label">Draft edge · model prior</span>
            <span className="mono tiny muted">Elo + side</span>
          </div>
          <div className="match-teams">
            <div className="match-team">
              <TeamMark name={c9.name} abbr={c9.abbr} size={44} />
              <div>
                <strong>Cloud9 Kia</strong>
                <span className="mono tiny">{Math.round(teamRating(data.model, c9.id))} Elo</span>
              </div>
            </div>
            <span className="match-vs">VS</span>
            <div className="match-team is-right">
              <div>
                <strong>{opp.name}</strong>
                <span className="mono tiny">{Math.round(teamRating(data.model, opp.id))} Elo</span>
              </div>
              <TeamMark name={opp.name} abbr={opp.abbr} size={44} />
            </div>
          </div>

          <div className="edge-rows">
            <div className="edge-row">
              <div className="edge-row-head">
                <span>C9 on blue side</span>
                <strong className="mono">{formatPercent(blueProb, 1)}</strong>
              </div>
              <ProbabilityBar leftPct={blueProb} height={7} />
            </div>
            <div className="edge-row">
              <div className="edge-row-head">
                <span>C9 on red side</span>
                <strong className="mono">{formatPercent(redProb, 1)}</strong>
              </div>
              <ProbabilityBar leftPct={redProb} height={7} />
            </div>
          </div>

          <div className="match-card-foot">
            <div>
              <span className="micro-label">Head-to-head</span>
              <p className="mono">
                C9 {h2h.seriesWinsA} – {h2h.seriesWinsB} {opp.abbr}
                <span className="muted"> in {h2h.series} series ({h2h.winsA}–{h2h.winsB} games)</span>
              </p>
            </div>
            {latestMeeting && (
              <div className="align-right">
                <span className="micro-label">Last meeting</span>
                <p className="mono">
                  {latestMeeting.scoreA}–{latestMeeting.scoreB}{' '}
                  <span className={latestMeeting.winner === 'A' ? 'txt-green' : 'txt-red'}>
                    {latestMeeting.winner === 'A' ? 'W' : 'L'}
                  </span>
                </p>
                <span className="muted tiny">{formatDate(latestMeeting.date)}</span>
              </div>
            )}
          </div>
        </aside>
      </section>

      <section>
        <div className="section-head">
          <div>
            <span className="section-number">01</span>
            <h3>Scout brief</h3>
          </div>
          <span className="muted small">
            Generated from {oppStats.games} {opp.name} games · {windowLabel}
          </span>
        </div>
        <div className="brief-grid">
          {brief.map((card, idx) => (
            <button
              key={card.id}
              className={`brief-card kind-${card.kind}`}
              style={{ ['--accent' as string]: KIND_COLOR[card.kind] }}
              onClick={() => navigate(card.page)}
            >
              <div className="brief-card-top">
                <span className="brief-index mono">{String(idx + 1).padStart(2, '0')}</span>
                <span className="brief-label">{card.label}</span>
                <IconArrow size={16} />
              </div>
              <h4>{card.headline}</h4>
              <p>{card.body}</p>
              <div className="brief-evidence mono">{card.evidence}</div>
            </button>
          ))}
        </div>
      </section>

      <div className="two-col uneven">
        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="section-number">02</span>
              <h3>Macro fingerprint</h3>
            </div>
            <button className="text-link" onClick={() => navigate('macro')}>
              Open Macro Lab <IconArrow size={14} />
            </button>
          </div>
          <div className="macro-compare">
            <div className="macro-compare-legend">
              <span>
                <i className="swatch swatch-cyan" /> Cloud9 Kia
              </span>
              <span>
                <i className="swatch swatch-amber" /> {opp.name}
              </span>
              <span className="muted">League avg in grey</span>
            </div>
            {MACRO_METRICS.map((metric) => {
              const a = macroValue(macroC9, metric.key);
              const b = macroValue(macroOpp, metric.key);
              const lg = macroValue(league, metric.key);
              const fmt = metric.key === 'visionPm' ? (v: number) => v.toFixed(2) : (v: number) => `${Math.round(v * 100)}%`;
              const delta = metric.key === 'visionPm' ? a - b : a - b;
              const deltaText = metric.key === 'visionPm'
                ? `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}`
                : `${delta >= 0 ? '+' : ''}${Math.round(delta * 100)} pts`;
              const max = metric.key === 'visionPm' ? 14 : 1;
              return (
                <div className="macro-compare-row" key={metric.key}>
                  <div className="macro-metric-name">
                    <strong>{metric.label}</strong>
                    <span className="muted tiny">{metric.blurb}</span>
                  </div>
                  <div className="macro-bars">
                    <div className="macro-bar-line">
                      <span className="macro-val mono">{fmt(a)}</span>
                      <div className="track">
                        <div className="track-fill is-c9" style={{ width: `${(a / max) * 100}%` }} />
                        <div className="track-avg" style={{ left: `${(lg / max) * 100}%` }} />
                      </div>
                    </div>
                    <div className="macro-bar-line">
                      <span className="macro-val mono">{fmt(b)}</span>
                      <div className="track">
                        <div className="track-fill is-opp" style={{ width: `${(b / max) * 100}%` }} />
                        <div className="track-avg" style={{ left: `${(lg / max) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                  <span className={`delta-pill ${delta >= 0 ? 'is-pos' : 'is-neg'}`}>{deltaText}</span>
                </div>
              );
            })}
          </div>
          <p className="panel-note">
            Sample: {macroC9.games} C9 games vs {macroOpp.games} {opp.name} games. Bars show team averages; grey tick marks
            the league baseline. Objective rates count the first team to complete each objective.
          </p>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="section-number">03</span>
              <h3>Recent series</h3>
            </div>
            <span className="muted tiny">Last 5 each</span>
          </div>
          <div className="form-block">
            <div className="form-block-head">
              <span className="form-team">
                <TeamMark name={c9.name} abbr={c9.abbr} size={24} /> Cloud9 Kia
              </span>
              <FormPills form={last5C9.map((r) => r.won)} />
            </div>
            <div className="form-list">
              {[...last5C9].reverse().map((r) => (
                <div className="form-row" key={r.seriesId}>
                  <span className={`form-dot ${r.won ? 'is-win' : 'is-loss'}`} />
                  <span className="form-date mono">{r.date.slice(5)}</span>
                  <span className="form-opp">vs {r.opponent}</span>
                  <span className="mono form-score">{r.score}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="form-block">
            <div className="form-block-head">
              <span className="form-team">
                <TeamMark name={opp.name} abbr={opp.abbr} size={24} /> {opp.name}
              </span>
              <FormPills form={last5Opp.map((r) => r.won)} />
            </div>
            <div className="form-list">
              {[...last5Opp].reverse().map((r) => (
                <div className="form-row" key={r.seriesId}>
                  <span className={`form-dot ${r.won ? 'is-win' : 'is-loss'}`} />
                  <span className="form-date mono">{r.date.slice(5)}</span>
                  <span className="form-opp">vs {r.opponent}</span>
                  <span className="mono form-score">{r.score}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="form-summary">
            <span>
              <strong className="mono">{c9Stats.wins}-{c9Stats.losses}</strong> C9 in window
            </span>
            <span>
              <strong className="mono">{oppStats.wins}-{oppStats.losses}</strong> {opp.abbr} in window
            </span>
            <span>
              <strong className="mono">{formatSignedPercent(oppStats.blueWinRate - oppStats.redWinRate)}</strong> side skew
            </span>
          </div>
        </section>
      </div>

      <section className="cta-strip">
        <div>
          <span className="micro-label">Next step</span>
          <h3>Run the series in the Fearless Draft Room.</h3>
          <p className="muted">
            The organizer carries every pick into the next game&apos;s global ban pool and updates the live win lean as
            each champion leaves the board.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('draft')}>
          Open Draft Room <IconArrow size={17} />
        </button>
      </section>
    </div>
  );
}
