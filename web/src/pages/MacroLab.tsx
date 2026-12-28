import { useMemo } from 'react';
import type { Dataset, Route, Team, WindowKey } from '../types';
import {
  MACRO_METRICS,
  formatDate,
  formatNumber,
  leagueMacro,
  macroPercentile,
  macroValue,
  opponentIdOfGame,
  ordinal,
  recentGamesFor,
  sideOfGame,
  teamMacro,
  teamName,
} from '../lib/data';
import type { MacroMetricKey } from '../lib/data';
import { TeamMark } from '../components/Brand';
import { RadarChart } from '../components/Charts';
import { IconArrow, IconSpark } from '../components/Icons';

interface Props {
  data: Dataset;
  c9: Team;
  opp: Team;
  windowKey: WindowKey;
  navigate: (r: Route) => void;
}

function fmtMetric(key: MacroMetricKey, v: number): string {
  if (key === 'visionPm') return v.toFixed(2);
  return `${Math.round(v * 100)}%`;
}

export function MacroLab({ data, c9, opp, windowKey, navigate }: Props) {
  const windowLabel = windowKey === '2026' ? '2026 season' : 'all 2025-2026 games';
  const c9Macro = useMemo(() => teamMacro(data, c9.id, windowKey), [data, c9.id, windowKey]);
  const oppMacro = useMemo(() => teamMacro(data, opp.id, windowKey), [data, opp.id, windowKey]);
  const league = useMemo(() => leagueMacro(data, windowKey), [data, windowKey]);
  const recentGames = useMemo(() => recentGamesFor(data, opp.id, 8, windowKey), [data, opp.id, windowKey]);

  const percentiles = useMemo(() => {
    const out: Record<string, { c9: number; opp: number }> = {};
    for (const m of MACRO_METRICS) {
      out[m.key] = {
        c9: macroPercentile(data, c9.id, m.key, windowKey),
        opp: macroPercentile(data, opp.id, m.key, windowKey),
      };
    }
    return out;
  }, [data, c9.id, opp.id, windowKey]);

  const radarAxes = MACRO_METRICS.map((m) => ({
    label: m.label === 'Vision / min' ? 'Vision' : m.label,
    a: macroValue(c9Macro, m.key),
    b: macroValue(oppMacro, m.key),
    max: m.key === 'visionPm' ? Math.max(12, macroValue(c9Macro, m.key) * 1.25, macroValue(oppMacro, m.key) * 1.25) : 1,
  }));

  const deltas = MACRO_METRICS.map((m) => {
    const a = macroValue(c9Macro, m.key);
    const b = macroValue(oppMacro, m.key);
    return { m, a, b, delta: m.key === 'visionPm' ? (a - b) / 10 : a - b, rawDelta: a - b };
  });
  const strongest = [...deltas].sort((x, y) => y.delta - x.delta)[0];
  const weakest = [...deltas].sort((x, y) => x.delta - y.delta)[0];

  const styleTags = useMemo(() => {
    const tags: string[] = [];
    if (c9Macro.firstBlood > league.firstBlood + 0.03) tags.push('Early blood hunters');
    if (c9Macro.firstDragon > league.firstDragon + 0.04) tags.push('Dragon-first tempo');
    if (c9Macro.firstHerald > league.firstHerald + 0.04) tags.push('Herald priority');
    if (c9Macro.visionPm > league.visionPm + 0.5) tags.push('Vision-heavy');
    if (c9Macro.firstBaron > league.firstBaron + 0.04) tags.push('Baron setup');
    if (c9Macro.goldDiff > league.goldDiff + 800) tags.push('Gold-diff winners');
    return tags.length ? tags : ['Balanced profile'];
  }, [c9Macro, league]);

  return (
    <div className="stack-lg">
      <section className="dossier-head panel">
        <div>
          <div className="eyebrow-row">
            <span className="pill pill-green">
              <IconSpark size={13} /> MACRO LAB
            </span>
            <span className="muted small">{windowLabel} · {c9Macro.games} C9 games · {oppMacro.games} {opp.abbr} games</span>
          </div>
          <h2 className="page-headline">Objective fingerprint: C9 vs {opp.name}</h2>
          <p className="page-sub">
            Early-game objective rates, vision and gold context to support draft decisions. Use the gaps to choose
            which objective to contest and which side of the map to play around.
          </p>
        </div>
        <div className="macro-tags">
          {styleTags.map((t) => (
            <span className="pill pill-cyan" key={t}>{t}</span>
          ))}
        </div>
      </section>

      <div className="macro-top">
        <section className="panel radar-panel">
          <div className="panel-head">
            <div>
              <span className="section-number">01</span>
              <h3>Shape of the series</h3>
            </div>
            <span className="muted tiny">Percentile context inside cards</span>
          </div>
          <div className="radar-wrap">
            <RadarChart axes={radarAxes} aLabel="Cloud9 Kia" bLabel={opp.name} />
            <div className="radar-side">
              <div className="radar-callout is-good">
                <span className="micro-label">C9 strongest edge</span>
                <strong>{strongest.m.label}</strong>
                <p className="mono">
                  {fmtMetric(strongest.m.key, strongest.a)} vs {fmtMetric(strongest.m.key, strongest.b)}
                  <em>
                    {strongest.m.key === 'visionPm'
                      ? ` ${strongest.rawDelta >= 0 ? '+' : ''}${strongest.rawDelta.toFixed(2)} / min`
                      : `${strongest.rawDelta >= 0 ? '+' : ''}${Math.round(strongest.rawDelta * 100)} pts`}
                  </em>
                </p>
              </div>
              <div className="radar-callout is-risk">
                <span className="micro-label">Biggest risk area</span>
                <strong>{weakest.m.label}</strong>
                <p className="mono">
                  {fmtMetric(weakest.m.key, weakest.a)} vs {fmtMetric(weakest.m.key, weakest.b)}
                  <em>
                    {weakest.m.key === 'visionPm'
                      ? ` ${weakest.rawDelta >= 0 ? '+' : ''}${weakest.rawDelta.toFixed(2)} / min`
                      : `${weakest.rawDelta >= 0 ? '+' : ''}${Math.round(weakest.rawDelta * 100)} pts`}
                  </em>
                </p>
              </div>
              <button className="text-link" onClick={() => navigate('scout')}>
                Turn this into a draft plan <IconArrow size={14} />
              </button>
            </div>
          </div>
          <p className="panel-note">
            Radar axes are scaled independently: objective rates use a 0-100% scale, vision uses a league-scaled
            maximum. Averages are per game, so different sample sizes do not distort the shape.
          </p>
        </section>

        <section className="macro-cards-grid">
          {MACRO_METRICS.map((m) => {
            const a = macroValue(c9Macro, m.key);
            const b = macroValue(oppMacro, m.key);
            const lg = macroValue(league, m.key);
            const delta = a - b;
            const p = percentiles[m.key];
            const max = m.key === 'visionPm' ? Math.max(12, a * 1.2, b * 1.2, lg * 1.2) : 1;
            return (
              <article className="macro-stat-card panel" key={m.key}>
                <div className="msc-head">
                  <span className="micro-label">{m.label}</span>
                  <span className={`delta-pill ${delta >= 0 ? 'is-pos' : 'is-neg'}`}>
                    {m.key === 'visionPm'
                      ? `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}`
                      : `${delta >= 0 ? '+' : ''}${Math.round(delta * 100)} pts`}
                  </span>
                </div>
                <div className="msc-values">
                  <div>
                    <span className="msc-team"><TeamMark name={c9.name} abbr={c9.abbr} size={20} /> C9</span>
                    <strong className="mono">{fmtMetric(m.key, a)}</strong>
                  </div>
                  <div className="align-right">
                    <span className="msc-team is-right"><TeamMark name={opp.name} abbr={opp.abbr} size={20} /> {opp.abbr}</span>
                    <strong className="mono">{fmtMetric(m.key, b)}</strong>
                  </div>
                </div>
                <div className="msc-bars">
                  <div className="msc-bar-line">
                    <div className="track">
                      <div className="track-fill is-c9" style={{ width: `${Math.min(100, (a / max) * 100)}%` }} />
                      <div className="track-avg" style={{ left: `${Math.min(100, (lg / max) * 100)}%` }} />
                    </div>
                    <span className="mono tiny">{ordinal(p.c9)}</span>
                  </div>
                  <div className="msc-bar-line">
                    <div className="track">
                      <div className="track-fill is-opp" style={{ width: `${Math.min(100, (b / max) * 100)}%` }} />
                      <div className="track-avg" style={{ left: `${Math.min(100, (lg / max) * 100)}%` }} />
                    </div>
                    <span className="mono tiny">{ordinal(p.opp)}</span>
                  </div>
                </div>
                <div className="msc-foot">
                  <span>{m.blurb}</span>
                  <span className="mono">League {fmtMetric(m.key, lg)}</span>
                </div>
              </article>
            );
          })}
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="section-number">02</span>
            <h3>Objective control matrix</h3>
          </div>
          <span className="muted tiny">Averages per game · {windowLabel}</span>
        </div>
        <div className="table-wrap">
          <table className="data-table compact-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th className="num">Cloud9 Kia</th>
                <th className="num">{opp.name}</th>
                <th className="num">League avg</th>
                <th className="num">Delta (C9 − {opp.abbr})</th>
                <th>Read</th>
              </tr>
            </thead>
            <tbody>
              {[
                { key: 'firstBlood', label: 'First Blood', pct: true },
                { key: 'firstTower', label: 'First Tower', pct: true },
                { key: 'firstDragon', label: 'First Dragon', pct: true },
                { key: 'firstHerald', label: 'First Rift Herald', pct: true },
                { key: 'firstBaron', label: 'First Baron', pct: true },
                { key: 'dragons', label: 'Dragons slain / game', pct: false },
                { key: 'grubs', label: 'Void Grubs slain / game', pct: false },
                { key: 'heralds', label: 'Rift Heralds slain / game', pct: false },
                { key: 'barons', label: 'Barons slain / game', pct: false },
                { key: 'towers', label: 'Towers destroyed / game', pct: false },
                { key: 'kills', label: 'Kills / game', pct: false },
                { key: 'deaths', label: 'Deaths / game', pct: false },
                { key: 'visionPm', label: 'Vision score / min', pct: false },
                { key: 'goldDiff', label: 'Final gold difference', pct: false },
              ].map((row) => {
                const k = row.key as keyof typeof c9Macro;
                const a = Number(c9Macro[k] ?? 0);
                const b = Number(oppMacro[k] ?? 0);
                const lg = Number(league[k] ?? 0);
                const d = a - b;
                const fmt = (v: number) =>
                  row.key === 'visionPm' ? v.toFixed(2) : row.pct ? `${Math.round(v * 100)}%` : row.key === 'goldDiff' ? `${v >= 0 ? '+' : ''}${Math.round(v).toLocaleString('en-US')}` : formatNumber(v, 2);
                const read =
                  row.pct || row.key === 'visionPm'
                    ? d > 0.03 || (row.key === 'visionPm' && d > 0.3)
                      ? 'C9 edge'
                      : d < -0.03 || (row.key === 'visionPm' && d < -0.3)
                        ? `${opp.abbr} edge`
                        : 'Even'
                    : Math.abs(d) < 0.05
                      ? 'Even'
                      : d > 0
                        ? 'C9 higher'
                        : `${opp.abbr} higher`;
                const tone = read === 'C9 edge' || read === 'C9 higher' ? 'is-pos' : read === 'Even' ? 'is-even' : 'is-neg';
                return (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    <td className="num mono">{fmt(a)}</td>
                    <td className="num mono">{fmt(b)}</td>
                    <td className="num mono muted">{fmt(lg)}</td>
                    <td className="num mono">
                      {row.key === 'visionPm' ? `${d >= 0 ? '+' : ''}${d.toFixed(2)}` : row.pct ? `${d >= 0 ? '+' : ''}${Math.round(d * 100)} pts` : `${d >= 0 ? '+' : ''}${formatNumber(d, 2)}`}
                    </td>
                    <td><span className={`delta-pill ${tone}`}>{read}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="panel-note">
          Note: “Final gold difference” is the end-of-game moneyDifference from GRID&apos;s final full state, not a
          15-minute snapshot. Objective flags are first-completion flags; kills, deaths, towers and vision are full-game
          team values.
        </p>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="section-number">03</span>
            <h3>{opp.name} recent games · objective log</h3>
          </div>
          <span className="muted tiny">Latest {recentGames.length} games</span>
        </div>
        <div className="table-wrap">
          <table className="data-table compact-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Patch</th>
                <th>Opponent</th>
                <th>Game</th>
                <th>Side</th>
                <th>Result</th>
                <th>First objectives won</th>
                <th className="num">Vision / min</th>
              </tr>
            </thead>
            <tbody>
              {recentGames.map((g) => {
                const side = sideOfGame(g, opp.id);
                const m = g.macro[side];
                const won = g.winner === side;
                const oppId = opponentIdOfGame(g, opp.id);
                const objectives = [
                  { k: 'FB', on: m.firstBlood },
                  { k: 'FT', on: m.firstTower },
                  { k: 'FD', on: m.firstDragon },
                  { k: 'FH', on: m.firstHerald },
                  { k: 'FBAR', on: m.firstBaron },
                ];
                return (
                  <tr key={g.id}>
                    <td className="mono">{formatDate(g.date)}</td>
                    <td className="mono">{g.patch}</td>
                    <td>{teamName(data, oppId)}</td>
                    <td className="mono">G{g.game}</td>
                    <td><span className={`side-dot side-${side}`}>{side}</span></td>
                    <td><span className={`result-pill ${won ? 'is-win' : 'is-loss'}`}>{won ? 'WIN' : 'LOSS'}</span></td>
                    <td>
                      <div className="obj-chips">
                        {objectives.map((o) => (
                          <span key={o.k} className={`obj-chip${o.on ? ' is-on' : ''}`} title={o.on ? `${o.k} secured by ${opp.abbr}` : `${o.k} conceded`}>{o.k}</span>
                        ))}
                      </div>
                    </td>
                    <td className="num mono">{m.visionPm.toFixed(1)}</td>
                  </tr>
                );
              })}
              {recentGames.length === 0 && (
                <tr>
                  <td colSpan={8} className="muted">No games in this window.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="panel-note">
          Objective chips are from {opp.name}&apos;s perspective: lit chips were secured by {opp.name}, dim chips were
          conceded. Recent games are not opponent-adjusted; use them as a form check alongside the season averages.
        </p>
      </section>
    </div>
  );
}
