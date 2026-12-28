import { useMemo, useState } from 'react';
import type { Dataset, Route, Team, WindowKey } from '../types';
import {
  banTargets,
  championRows,
  fearlessProfile,
  formatDate,
  formatPercent,
  formatSignedPercent,
  macroPercentile,
  ordinal,
  recentSeriesFor,
  teamDraftStats,
  teamMacro,
} from '../lib/data';
import { ChampMark, TeamMark } from '../components/Brand';
import { HBar } from '../components/Charts';
import { IconArrow, IconSpark } from '../components/Icons';

interface Props {
  data: Dataset;
  c9: Team;
  opp: Team;
  windowKey: WindowKey;
  navigate: (r: Route) => void;
}

const ROLE_COLORS: Record<string, string> = {
  Top: '#ffb454',
  Jungle: '#57e3a1',
  Mid: '#b09cff',
  ADC: '#55d6ff',
  Support: '#ff8c8c',
  Flex: '#9fb3c2',
};

export function ScoutReport({ data, c9, opp, windowKey, navigate }: Props) {
  const [showAll, setShowAll] = useState(false);
  const windowLabel = windowKey === '2026' ? '2026 season' : 'all 2025-2026 games';

  const stats = useMemo(() => teamDraftStats(data, opp.id, windowKey), [data, opp.id, windowKey]);
  const rows = useMemo(() => championRows(data, stats), [data, stats]);
  const targets = useMemo(() => banTargets(data, stats), [data, stats]);
  const fear = useMemo(() => fearlessProfile(data, opp.id, windowKey), [data, opp.id, windowKey]);
  const recent = useMemo(() => recentSeriesFor(data, opp.id, 8, windowKey), [data, opp.id, windowKey]);
  const oppMacro = useMemo(() => teamMacro(data, opp.id, windowKey), [data, opp.id, windowKey]);
  const c9Macro = useMemo(() => teamMacro(data, c9.id, windowKey), [data, c9.id, windowKey]);

  const visibleRows = showAll ? rows : rows.slice(0, 12);
  const topPick = rows[0];
  const topBan = targets[0];
  const g1Fav = fear.topG1Picks[0];
  const lateFav = fear.topLatePicks[0];
  const blueDelta = stats.blueWinRate - stats.redWinRate;
  const maxPick = Math.max(1, ...rows.map((r) => r.picks));

  const bestMacroMetric = [
    { key: 'firstDragon', label: 'First Dragon', c9: c9Macro.firstDragon, opp: oppMacro.firstDragon },
    { key: 'firstBlood', label: 'First Blood', c9: c9Macro.firstBlood, opp: oppMacro.firstBlood },
    { key: 'firstTower', label: 'First Tower', c9: c9Macro.firstTower, opp: oppMacro.firstTower },
    { key: 'firstHerald', label: 'First Herald', c9: c9Macro.firstHerald, opp: oppMacro.firstHerald },
    { key: 'firstBaron', label: 'First Baron', c9: c9Macro.firstBaron, opp: oppMacro.firstBaron },
  ].sort((a, b) => b.c9 - b.opp - (a.c9 - a.opp))[0];

  return (
    <div className="stack-lg">
      <section className="dossier-head panel">
        <div>
          <div className="eyebrow-row">
            <span className="pill pill-amber">
              <IconSpark size={13} /> OPPONENT DOSSIER
            </span>
            <span className="muted small">{windowLabel}</span>
          </div>
          <h2 className="page-headline">{opp.name} draft report</h2>
          <p className="page-sub">
            What {opp.name} picks, what they ban, how their pool shrinks under Fearless Draft, and which numbers C9 can
            attack first. Every card carries its own sample size.
          </p>
        </div>
        <div className="dossier-head-side">
          <div className="mini-stat">
            <span className="micro-label">Games analyzed</span>
            <strong className="mono">{stats.games}</strong>
            <span className="muted tiny">{stats.series} series</span>
          </div>
          <div className="mini-stat">
            <span className="micro-label">Win rate</span>
            <strong className="mono">{formatPercent(stats.winRate)}</strong>
            <span className="muted tiny">{stats.wins}W – {stats.losses}L</span>
          </div>
          <div className="mini-stat">
            <span className="micro-label">Side skew</span>
            <strong className="mono">{formatSignedPercent(blueDelta)}</strong>
            <span className="muted tiny">blue vs red</span>
          </div>
        </div>
      </section>

      <div className="stat-strip">
        <div className="stat-tile">
          <span className="micro-label">Top pick</span>
          {topPick ? (
            <>
              <div className="stat-tile-main">
                <ChampMark name={topPick.champ} size={38} />
                <strong>{topPick.champ}</strong>
              </div>
              <span className="muted tiny">
                {topPick.picks} picks · {formatPercent(topPick.winRate)} WR · {topPick.firstPicks} first picks
              </span>
            </>
          ) : (
            <span className="muted small">No picks in this window</span>
          )}
        </div>
        <div className="stat-tile">
          <span className="micro-label">Top ban priority</span>
          {topBan ? (
            <>
              <div className="stat-tile-main">
                <ChampMark name={topBan.champ} size={38} />
                <strong>{topBan.champ}</strong>
              </div>
              <span className="muted tiny">
                {topBan.picks} picks · {formatPercent(topBan.winRate)} WR · score {Math.round(topBan.banPriority)}
              </span>
            </>
          ) : (
            <span className="muted small">No sample with 3+ picks</span>
          )}
        </div>
        <div className="stat-tile">
          <span className="micro-label">Game 1 comfort</span>
          {g1Fav ? (
            <>
              <div className="stat-tile-main">
                <ChampMark name={g1Fav.champ} size={38} />
                <strong>{g1Fav.champ}</strong>
              </div>
              <span className="muted tiny">
                {g1Fav.count} of {fear.g1.games} Game 1s · {formatPercent(fear.g1.winRate)} G1 win rate
              </span>
            </>
          ) : (
            <span className="muted small">No Game 1 sample</span>
          )}
        </div>
        <div className="stat-tile">
          <span className="micro-label">Game 3+ win rate</span>
          <strong className="mono stat-big">{fear.g3plusGames ? formatPercent(fear.g3plusWinRate) : '—'}</strong>
          <span className="muted tiny">
            {fear.g3plusGames ? `${fear.g3plusWins}W – ${fear.g3plusGames - fear.g3plusWins}L in ${fear.g3plusGames} late games` : 'No Game 3+ games'}
          </span>
        </div>
      </div>

      <div className="two-col uneven">
        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="section-number">01</span>
              <h3>{opp.name} champion pool</h3>
            </div>
            <span className="muted tiny">Sorted by picks · {windowLabel}</span>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Champion</th>
                  <th className="num">Picks</th>
                  <th className="num">Pick %</th>
                  <th className="num">W–L</th>
                  <th className="num">Win rate</th>
                  <th className="num">First picks</th>
                  <th className="num" title="Times the opponent banned this champion against them">Respect</th>
                  <th className="num" title="Win rate with the champion minus win rate without it (observational)">Swing</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r) => (
                  <tr key={r.champ}>
                    <td>
                      <div className="champ-cell">
                        <ChampMark name={r.champ} size={32} />
                        <div>
                          <strong>{r.champ}</strong>
                          <span className="role-tag" style={{ color: ROLE_COLORS[r.role] ?? '#9fb3c2' }}>
                            {r.role}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="num">
                      <div className="num-bar-cell">
                        <span className="mono">{r.picks}</span>
                        <HBar value={r.picks} max={maxPick} color={ROLE_COLORS[r.role] ?? '#55d6ff'} />
                      </div>
                    </td>
                    <td className="num mono">{formatPercent(r.pickRate)}</td>
                    <td className="num mono">{r.wins}–{r.losses}</td>
                    <td className="num mono">
                      <span className={r.winRate >= 0.55 ? 'txt-green' : r.winRate < 0.45 ? 'txt-red' : ''}>
                        {formatPercent(r.winRate)}
                      </span>
                    </td>
                    <td className="num mono">{r.firstPicks}</td>
                    <td className="num mono">{r.bannedByOpp}</td>
                    <td className={`num mono ${r.swing >= 0 ? 'txt-green' : 'txt-red'}`}>
                      {r.picks ? formatSignedPercent(r.swing) : '—'}
                    </td>
                  </tr>
                ))}
                {visibleRows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="muted">
                      No games for {opp.name} in this window. Switch the window to “All”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {rows.length > 12 && (
            <button className="btn btn-ghost btn-sm table-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show top 12' : `Show all ${rows.length} champions`}
            </button>
          )}
          <p className="panel-note">
            “Respect” counts bans used against {opp.name} by opponents. “Swing” compares {opp.name}&apos;s win rate in games
            where they picked the champion with games where they did not; it is an observational signal, not a causal
            effect, and small samples move it a lot.
          </p>
        </section>

        <section className="panel ban-board">
          <div className="panel-head">
            <div>
              <span className="section-number">02</span>
              <h3>Ban priority board</h3>
            </div>
            <span className="muted tiny">Pick frequency × shrunk WR</span>
          </div>
          <p className="panel-sub">
            Candidates ranked by how often {opp.name} drafts them, how well they win with them, and whether they spend
            a first pick on them.
          </p>
          <div className="ban-list">
            {targets.slice(0, 6).map((t, i) => (
              <div className="ban-row-card" key={t.champ}>
                <span className="ban-rank mono">{i + 1}</span>
                <ChampMark name={t.champ} size={42} />
                <div className="ban-copy">
                  <div className="ban-headline">
                    <strong>{t.champ}</strong>
                    <span className="role-tag" style={{ color: ROLE_COLORS[t.role] ?? '#9fb3c2' }}>
                      {t.role}
                    </span>
                    <span className="mono ban-score">{Math.round(t.banPriority)}</span>
                  </div>
                  <div className="ban-meter">
                    <HBar value={t.banPriority} max={Math.max(1, targets[0]?.banPriority ?? 1)} color="#ffc266" height={5} />
                  </div>
                  <span className="muted tiny">
                    {t.picks} picks ({formatPercent(t.pickRate)}) · {t.wins}W–{t.losses}L · {formatPercent(t.winRate)} WR · {t.firstPicks} first picks
                  </span>
                </div>
              </div>
            ))}
            {targets.length === 0 && <p className="muted small">No champion reached the 3-pick threshold in this window.</p>}
          </div>
          <button className="btn btn-secondary btn-sm ban-cta" onClick={() => navigate('draft')}>
            Put {opp.abbr} on the clock <IconArrow size={15} />
          </button>
          <p className="panel-note">
            Priority score = pick rate × shrunk win rate × first-pick weighting (0-100). Shrinkage adds five 50% prior
            games so a 2-game sample does not dominate.
          </p>
        </section>
      </div>

      <div className="two-col even">
        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="section-number">03</span>
              <h3>Fearless shift by game</h3>
            </div>
            <span className="muted tiny">{opp.name} · {windowLabel}</span>
          </div>
          <div className="fearless-game-list">
            {stats.byGame.map((bg) => {
              const poolRow = fear.poolAtGame.find((p) => p.game === bg.game);
              return (
                <div className={`fg-row${bg.games === 0 ? ' is-empty' : ''}`} key={bg.game}>
                  <div className="fg-game">
                    <strong className="mono">G{bg.game}</strong>
                    <span className="muted tiny">{bg.games} {bg.games === 1 ? 'game' : 'games'}</span>
                  </div>
                  <div className="fg-wr">
                    <strong className="mono">{bg.games ? formatPercent(bg.winRate) : '—'}</strong>
                    <span className="muted tiny">{bg.games ? `${bg.wins}W–${bg.games - bg.wins}L` : 'no sample'}</span>
                  </div>
                  <div className="fg-pool">
                    <span className="micro-label">Fearless removed</span>
                    <strong className="mono">{bg.games ? Math.round(poolRow?.avgUnavailable ?? 0) : '—'}<em> champs</em></strong>
                  </div>
                  <div className="fg-picks">
                    {bg.picks.slice(0, 4).map((p) => (
                      <span className="pick-chip" key={p.champ}>
                        {p.champ}<em>{p.count}</em>
                      </span>
                    ))}
                    {bg.games === 0 && <span className="muted tiny">Series rarely reach this game.</span>}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="panel-note">
            “Fearless removed” is the average number of champions already unavailable from earlier games in the same
            series. Every Game 3 sample in the corpus respected the rule; Game 4 and Game 5 samples are much smaller.
          </p>
        </section>

        <section className="panel pool-pressure">
          <div className="panel-head">
            <div>
              <span className="section-number">04</span>
              <h3>Pool pressure</h3>
            </div>
            <span className="muted tiny">Fearless Draft</span>
          </div>
          <div className="pressure-steps">
            {[1, 2, 3, 4, 5].map((gn) => {
              const p = fear.poolAtGame.find((x) => x.game === gn);
              const removed = Math.round(p?.avgUnavailable ?? (gn - 1) * 10);
              const avail = data.champions.length - removed;
              return (
                <div className={`pressure-step${gn === 1 ? ' is-now' : ''}`} key={gn}>
                  <span className="mono tiny">G{gn}</span>
                  <div className="pressure-bar">
                    <div
                      className={`pressure-fill${gn >= 3 ? ' is-late' : ''}`}
                      style={{ width: `${Math.max(8, (avail / data.champions.length) * 100)}%` }}
                    />
                  </div>
                  <strong className="mono">{p?.games ? avail : '—'}</strong>
                  <span className="muted tiny">{p?.games ? `${p.games} ${p.games === 1 ? 'game' : 'games'}` : 'no data'}</span>
                </div>
              );
            })}
          </div>
          <div className="pressure-cards">
            <div className="pressure-card">
              <span className="micro-label">Game 1 comfort picks</span>
              <div className="chip-cloud">
                {fear.topG1Picks.map((p) => (
                  <span className="pick-chip" key={p.champ}>{p.champ}<em>{p.count}</em></span>
                ))}
                {fear.topG1Picks.length === 0 && <span className="muted small">No Game 1 sample.</span>}
              </div>
            </div>
            <div className="pressure-card">
              <span className="micro-label">Game 3+ fallback picks</span>
              <div className="chip-cloud">
                {fear.topLatePicks.map((p) => (
                  <span className="pick-chip is-late" key={p.champ}>{p.champ}<em>{p.count}</em></span>
                ))}
                {fear.topLatePicks.length === 0 && <span className="muted small">No Game 3+ sample.</span>}
              </div>
            </div>
          </div>
          <div className="pressure-note">
            <IconSpark size={16} />
            <p>
              {g1Fav ? (
                <>
                  <strong>Scout angle:</strong> {opp.name} goes to <strong>{g1Fav.champ}</strong> early ({g1Fav.count} Game 1
                  picks). If it is allowed through Game 1, it disappears for the rest of the series; if it is banned, the
                  next comfort pick moves up. In Game 3+ their most repeated fallback is{' '}
                  <strong>{lateFav?.champ ?? '—'}</strong>
                  {lateFav ? ` (${lateFav.count} picks)` : ''}.
                </>
              ) : (
                'Not enough Game 1 data in this window to build a Fearless angle.'
              )}
            </p>
          </div>
        </section>
      </div>

      <section>
        <div className="section-head">
          <div>
            <span className="section-number">05</span>
            <h3>How to win: data-backed counters</h3>
          </div>
          <span className="muted small">Observational edges from {windowLabel}</span>
        </div>
        <div className="counter-grid">
          {topBan && (
            <article className="counter-card">
              <span className="counter-tag">DRAFT · BAN</span>
              <h4>Take {topBan.champ} off the board early</h4>
              <p>
                {opp.name} drafted {topBan.champ} in {topBan.picks} of {stats.games} games ({formatPercent(topBan.pickRate)})
                and won {topBan.wins} of them ({formatPercent(topBan.winRate)}). {topBan.firstPicks > 0
                  ? `${topBan.firstPicks} of those were first-pick selections, so it is a comfort pick rather than a late counter.`
                  : 'Most picks came later in the draft, so a second-phase ban can still remove it.'}
              </p>
              <div className="counter-evidence mono">
                {topBan.wins}W–{topBan.losses}L with pick · {topBan.bannedByOpp} opponent bans · priority {Math.round(topBan.banPriority)}/100
              </div>
            </article>
          )}
          <article className="counter-card">
            <span className="counter-tag">DRAFT · FEARLESS</span>
            <h4>Use the pool squeeze in Games 2–4</h4>
            <p>
              {fear.g3plusGames > 0 && g1Fav ? (
                <>
                  {opp.name} is {formatPercent(fear.g1.winRate)} in Game 1 ({fear.g1.games} games) and{' '}
                  {formatPercent(fear.g3plusWinRate)} in Game 3+ ({fear.g3plusGames} games). Their Game 1 comfort pick{' '}
                  {g1Fav.champ} is automatically removed once picked, so plan the Game 2 ban phase around the fallback{' '}
                  {lateFav?.champ ?? 'pool'} rather than chasing the same ban twice.
                </>
              ) : (
                <>Not enough late-series games in this window to compare Game 1 and Game 3+ win rates.</>
              )}
            </p>
            <div className="counter-evidence mono">
              G1 {fear.g1.games} games · G3+ {fear.g3plusGames} games · avg {fear.avgUnavailableG3.toFixed(0)} removed by G3
            </div>
          </article>
          <article className="counter-card">
            <span className="counter-tag">MACRO · OBJECTIVE</span>
            <h4>Lean into {bestMacroMetric.label.toLowerCase()}</h4>
            <p>
              C9 wins the first {bestMacroMetric.label.replace('First ', '')} in {formatPercent(bestMacroMetric.c9)} of games
              versus {opp.name}&apos;s {formatPercent(bestMacroMetric.opp)} ({formatSignedPercent(bestMacroMetric.c9 - bestMacroMetric.opp)}).
              {bestMacroMetric.key === 'firstDragon' && oppMacro.firstDragon < 0.55
                ? ' Make the first drake a hard contest: LYON concede it more than half the time, and dragon soul pressure compounds in long series.'
                : ' Build the early game plan around this objective and track whether LYON adjusts after Game 1.'}
            </p>
            <div className="counter-evidence mono">
              {ordinal(macroPercentile(data, c9.id, bestMacroMetric.key as 'firstBlood', windowKey))} percentile C9 ·{' '}
              {ordinal(macroPercentile(data, opp.id, bestMacroMetric.key as 'firstBlood', windowKey))} percentile {opp.abbr} · {formatPercent(bestMacroMetric.c9)} vs {formatPercent(bestMacroMetric.opp)}
            </div>
          </article>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="section-number">06</span>
            <h3>Recent series</h3>
          </div>
          <span className="muted tiny">Latest {recent.length} {opp.name} series</span>
        </div>
        <div className="table-wrap">
          <table className="data-table compact-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Event</th>
                <th>Opponent</th>
                <th className="num">Score</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.id}>
                  <td className="mono">{formatDate(r.date)}</td>
                  <td>{r.event || '—'}</td>
                  <td>
                    <span className="recent-opp">
                      <TeamMark name={r.opponent} abbr={r.opponent.slice(0, 4).toUpperCase()} size={24} />
                      {r.opponent}
                    </span>
                  </td>
                  <td className="num mono">{r.score}</td>
                  <td>
                    <span className={`result-pill ${r.won ? 'is-win' : 'is-loss'}`}>{r.won ? 'WIN' : 'LOSS'}</span>
                  </td>
                </tr>
              ))}
              {recent.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">No series in this window.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
