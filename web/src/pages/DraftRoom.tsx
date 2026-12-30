import { useEffect, useMemo, useState } from 'react';
import type { Dataset, DraftAction, DraftState, Route, Side, Team, WindowKey } from '../types';
import {
  DRAFT_ORDER,
  MAX_GAMES,
  advanceGame,
  applyAction,
  bansForSide,
  isChampionAvailable,
  isGameComplete,
  isSeriesComplete,
  missingRole,
  picksForSide,
  resetGame,
  resetSeries,
  slotForStep,
  undoAction,
  unavailableSet,
} from '../lib/draft';
import {
  draftProbability,
  formatPercent,
  roleOf,
  teamDraftStats,
} from '../lib/data';
import { ChampMark, TeamMark } from '../components/Brand';
import { ProbabilityBar } from '../components/Charts';
import {
  IconArrow,
  IconBolt,
  IconCheck,
  IconInfo,
  IconLock,
  IconReset,
  IconSearch,
  IconUndo,
} from '../components/Icons';

interface Props {
  data: Dataset;
  c9: Team;
  opp: Team;
  windowKey: WindowKey;
  navigate: (r: Route) => void;
}

interface SuggestionItem {
  champ: string;
  count: number;
  total: number;
  rate: number;
  role: string;
  isNeed: boolean;
}

interface Suggestions {
  teamId: string;
  teamName: string;
  items: SuggestionItem[];
  total: number;
  scope: string;
  needRole: string | null;
}

const ROLE_COLORS: Record<string, string> = {
  Top: '#ffb454',
  Jungle: '#57e3a1',
  Mid: '#b09cff',
  ADC: '#55d6ff',
  Support: '#ff8c8c',
  Flex: '#9fb3c2',
};

function roleShort(role: string): string {
  return role === 'Support' ? 'SUP' : role === 'Jungle' ? 'JGL' : role.toUpperCase();
}

const STORAGE_KEY = 'skydraft.series.v1';

interface StoredSeries {
  state: DraftState;
  currentGame: number;
  c9Side: Side;
  c9Score: number;
  oppScore: number;
}

function isSide(value: unknown): value is Side {
  return value === 'blue' || value === 'red';
}

/** Restore a draft that was in progress in this browser. Never throws on corrupted storage. */
function loadSeries(): StoredSeries | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<StoredSeries>;
    const state = data.state;
    if (
      !state ||
      !Array.isArray(state.actions) ||
      !Array.isArray(state.priorPicks) ||
      !Array.isArray(state.priorGames)
    ) {
      return null;
    }
    const validAction = (a: unknown): a is DraftAction => {
      if (!a || typeof a !== 'object') return false;
      const x = a as Partial<DraftAction>;
      return (
        typeof x.seq === 'number' &&
        Number.isInteger(x.seq) &&
        x.seq >= 1 &&
        x.seq <= 20 &&
        (x.type === 'ban' || x.type === 'pick') &&
        isSide(x.side) &&
        typeof x.champ === 'string' &&
        x.champ.length > 0
      );
    };
    const validPriorGame = (g: unknown): g is DraftState['priorGames'][number] => {
      if (!g || typeof g !== 'object') return false;
      const x = g as Partial<DraftState['priorGames'][number]>;
      return (
        typeof x.game === 'number' &&
        Number.isInteger(x.game) &&
        x.game >= 1 &&
        x.game <= MAX_GAMES &&
        Array.isArray(x.picks) &&
        x.picks.every((p) => typeof p === 'string')
      );
    };
    if (
      !state.actions.every(validAction) ||
      !state.priorPicks.every((p) => typeof p === 'string') ||
      !state.priorGames.every(validPriorGame)
    ) {
      return null;
    }
    const game = Number(data.currentGame);
    if (!Number.isInteger(game) || game < 1 || game > MAX_GAMES) return null;
    if (!isSide(data.c9Side)) return null;
    const safeScore = (v: unknown): number =>
      typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3 ? v : 0;
    return {
      state: {
        actions: state.actions as DraftAction[],
        priorPicks: state.priorPicks as string[],
        priorGames: state.priorGames as DraftState['priorGames'],
      },
      currentGame: game,
      c9Side: data.c9Side,
      c9Score: safeScore(data.c9Score),
      oppScore: safeScore(data.oppScore),
    };
  } catch {
    return null;
  }
}

export function DraftRoom({ data, c9, opp, windowKey, navigate }: Props) {
  const [restored] = useState(loadSeries);
  const [state, setState] = useState<DraftState>(restored?.state ?? { actions: [], priorPicks: [], priorGames: [] });
  const [currentGame, setCurrentGame] = useState(restored?.currentGame ?? 1);
  const [c9Side, setC9Side] = useState<Side>(restored?.c9Side ?? 'blue');
  const [c9Score, setC9Score] = useState(restored?.c9Score ?? 0);
  const [oppScore, setOppScore] = useState(restored?.oppScore ?? 0);
  const [roleFilter, setRoleFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<'presence' | 'name'>('presence');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Keep the in-progress series in this browser only (no network, no GRID data) so a refresh does not lose a draft.
  useEffect(() => {
    try {
      const payload: StoredSeries = { state, currentGame, c9Side, c9Score, oppScore };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Private mode or full storage: the draft still works in memory.
    }
  }, [state, currentGame, c9Side, c9Score, oppScore]);

  const blueId = c9Side === 'blue' ? c9.id : opp.id;
  const redId = c9Side === 'red' ? c9.id : opp.id;
  const teamForSide = (side: Side): Team => (side === 'blue' ? (c9Side === 'blue' ? c9 : opp) : c9Side === 'red' ? c9 : opp);

  const slot = slotForStep(state.actions);
  const complete = isGameComplete(state);
  const seriesDone = isSeriesComplete(state, currentGame);
  const seriesWinner = c9Score >= 3 ? c9.name : oppScore >= 3 ? opp.name : null;
  const seriesOver = seriesDone || seriesWinner !== null;
  const unavailable = useMemo(() => unavailableSet(state), [state]);
  const prob = draftProbability(data.model, blueId, redId, state.actions);
  const c9WinProb = c9Side === 'blue' ? prob.pBlue : 1 - prob.pBlue;
  const prior = draftProbability(data.model, blueId, redId, []);
  const c9Prior = c9Side === 'blue' ? prior.pBlue : 1 - prior.pBlue;
  const pickCount = state.actions.filter((a) => a.type === 'pick').length;

  const suggestions: Suggestions | null = useMemo(() => {
    if (!slot) return null;
    const side = slot.side;
    const teamId = side === 'blue' ? blueId : redId;
    const team = teamForSide(side);
    const stats = teamDraftStats(data, teamId, windowKey);
    const perGame = slot.type === 'pick' ? stats.pickByGame[currentGame] : stats.banByGame[currentGame];
    let counts: Record<string, number> = { ...(perGame ?? {}) };
    let total = Object.values(counts).reduce((s, v) => s + v, 0);
    let scope = `Game ${currentGame} ${slot.type}s`;
    const minSample = slot.type === 'pick' ? 10 : 5;
    if (total < minSample) {
      counts = {};
      for (const [champ, t] of Object.entries(stats.tallies)) {
        const v = slot.type === 'pick' ? t.picks : t.bansMade;
        if (v > 0) counts[champ] = v;
      }
      total = Object.values(counts).reduce((s, v) => s + v, 0);
      scope = `all ${windowKey === '2026' ? '2026' : '2025-26'} ${slot.type}s`;
    }
    const needRole = slot.type === 'pick' ? missingRole(state.actions, side, data.roleOrder) : null;
    const items: SuggestionItem[] = Object.entries(counts)
      .filter(([champ]) => isChampionAvailable(state, champ))
      .map(([champ, count]) => {
        const role = roleOf(data, champ);
        return {
          champ,
          count,
          total,
          rate: total ? count / total : 0,
          role,
          isNeed: needRole !== null && role === needRole,
        };
      })
      .sort(
        (a, b) =>
          Number(b.isNeed) - Number(a.isNeed) ||
          b.count - a.count ||
          a.champ.localeCompare(b.champ),
      )
      .slice(0, 5);
    return { teamId, teamName: team.name, items, total, scope, needRole };
  }, [slot, state, currentGame, blueId, redId, data, windowKey, c9Side]); // eslint-disable-line react-hooks/exhaustive-deps

  const pool = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.champions
      .filter((c) => !unavailable.has(c.name))
      .filter((c) => roleFilter === 'All' || c.role === roleFilter)
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .sort((a, b) =>
        sortMode === 'name' ? a.name.localeCompare(b.name) : b.presence - a.presence || b.picks - a.picks || a.name.localeCompare(b.name),
      );
  }, [data.champions, unavailable, roleFilter, query, sortMode]);

  const needRole = slot?.type === 'pick' ? missingRole(state.actions, slot.side, data.roleOrder) : null;

  // deterministic player assignment for picks: match role, else next unused roster player
  const playerForPick = (action: DraftAction, allActions: DraftAction[]): string | null => {
    const team = teamForSide(action.side);
    const earlier = allActions.filter((a) => a.type === 'pick' && a.side === action.side && a.seq < action.seq);
    const used = new Set<string>();
    const assignment = (a: DraftAction): string | null => {
      const role = a.role ?? roleOf(data, a.champ);
      const candidate =
        team.players.find((p) => p.role === role && !used.has(p.name)) ??
        team.players.find((p) => !used.has(p.name));
      if (!candidate) return null;
      used.add(candidate.name);
      return candidate.name;
    };
    for (const e of earlier) assignment(e);
    return assignment(action);
  };

  const handlePick = (champ: string) => {
    const result = applyAction(state, champ, roleOf(data, champ));
    if (!result.ok || !result.state) {
      setToast(result.error ?? 'That champion is not available.');
      return;
    }
    setState(result.state);
  };

  const handleUndo = () => {
    if (state.actions.length === 0) return;
    setState(undoAction(state));
    setToast(null);
  };

  const handleResetGame = () => {
    if (state.actions.length === 0) return;
    setState(resetGame(state));
    setToast('Current game board cleared. Fearless bans are unchanged.');
  };

  const handleResetSeries = () => {
    setState(resetSeries());
    setCurrentGame(1);
    setC9Score(0);
    setOppScore(0);
    setToast('Series reset. Game 1 starts with the full champion pool.');
  };

  const handleAdvance = () => {
    const result = advanceGame(state, currentGame);
    if (!result.ok || !result.state) {
      setToast(result.error ?? 'Finish the draft first.');
      return;
    }
    const removed = state.actions.filter((a) => a.type === 'pick').length;
    setState(result.state);
    setCurrentGame((g) => Math.min(MAX_GAMES, g + 1));
    setToast(`Game ${Math.min(MAX_GAMES, currentGame + 1)} ready. ${removed} picks added to the Fearless ban pool.`);
  };

  const autoComplete = () => {
    let s = state;
    for (let i = 0; i < 20; i += 1) {
      const nextSlot = slotForStep(s.actions);
      if (!nextSlot) break;
      const side = nextSlot.side;
      const teamId = side === 'blue' ? blueId : redId;
      const stats = teamDraftStats(data, teamId, windowKey);
      const perGame = nextSlot.type === 'pick' ? stats.pickByGame[currentGame] : stats.banByGame[currentGame];
      let counts: Record<string, number> = { ...(perGame ?? {}) };
      if (Object.values(counts).reduce((a, b) => a + b, 0) < (nextSlot.type === 'pick' ? 10 : 5)) {
        counts = {};
        for (const [champ, t] of Object.entries(stats.tallies)) {
          const v = nextSlot.type === 'pick' ? t.picks : t.bansMade;
          if (v > 0) counts[champ] = v;
        }
      }
      const need = nextSlot.type === 'pick' ? missingRole(s.actions, side, data.roleOrder) : null;
      let avail = Object.entries(counts)
        .filter(([champ]) => isChampionAvailable(s, champ))
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      if (need) {
        const fitting = avail.filter(([champ]) => roleOf(data, champ) === need);
        if (fitting.length > 0) avail = fitting;
      }
      let champ = avail[0]?.[0];
      if (!champ) {
        const fallback = data.champions
          .filter((c) => isChampionAvailable(s, c.name))
          .sort((a, b) => b.presence - a.presence)[0];
        champ = fallback?.name;
      }
      if (!champ) break;
      const res = applyAction(s, champ, roleOf(data, champ));
      if (!res.ok || !res.state) break;
      s = res.state;
    }
    setState(s);
    setToast('Draft auto-completed from each side\'s historical tendencies. Review and edit before locking.');
  };

  const exportDraft = () => {
    const lines: string[] = [];
    lines.push(`SkyDraft draft sheet — ${c9.name} vs ${opp.name} — Game ${currentGame}`);
    lines.push(`C9 side: ${c9Side}; series: C9 ${c9Score} - ${oppScore} ${opp.abbr}`);
    lines.push(`Fearless banned (${state.priorPicks.length}): ${state.priorPicks.join(', ') || 'none'}`);
    lines.push('');
    for (const side of ['blue', 'red'] as const) {
      const team = teamForSide(side);
      const bans = bansForSide(state.actions, side).map((a) => a.champ);
      const picks = picksForSide(state.actions, side).map((a) => `${a.champ} (${roleShort(a.role ?? 'Flex')})`);
      lines.push(`${side.toUpperCase()} — ${team.name}`);
      lines.push(`  Bans: ${bans.join(', ') || '—'}`);
      lines.push(`  Picks: ${picks.join(', ') || '—'}`);
    }
    lines.push('');
    lines.push(`Model lean: ${c9.name} ${formatPercent(c9WinProb, 1)} (${pickCount}/10 picks applied)`);
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skydraft-${opp.abbr}-game${currentGame}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onTheClockTeam = slot ? teamForSide(slot.side) : null;
  const onTheClockLabel = slot
    ? `${slot.side === 'blue' ? 'Blue' : 'Red'} ${slot.type} · ${onTheClockTeam?.name}`
    : 'Draft complete';

  return (
    <div className="stack-md">
      {toast && (
        <div className="toast" role="status">
          <IconInfo size={16} /> {toast}
        </div>
      )}

      <section className="draft-toolbar panel">
        <div className="series-score">
          <div className="score-team">
            <TeamMark name={c9.name} abbr={c9.abbr} size={34} />
            <div>
              <span className="micro-label">Cloud9 Kia</span>
              <div className="score-controls">
                <button className="step-btn" onClick={() => setC9Score((v) => Math.max(0, v - 1))} aria-label="Decrease C9 series score">−</button>
                <strong className="score-value mono">{c9Score}</strong>
                <button className="step-btn" onClick={() => setC9Score((v) => Math.min(3, v + 1))} aria-label="Increase C9 series score">+</button>
              </div>
            </div>
          </div>
          <div className="series-mid">
            <span className="mono tiny muted">BEST OF 5</span>
            <span className="game-badge">Game {currentGame}</span>
            <span className="mono tiny muted">FEARLESS</span>
          </div>
          <div className="score-team is-right">
            <div>
              <span className="micro-label">{opp.name}</span>
              <div className="score-controls is-right">
                <button className="step-btn" onClick={() => setOppScore((v) => Math.max(0, v - 1))} aria-label="Decrease opponent series score">−</button>
                <strong className="score-value mono">{oppScore}</strong>
                <button className="step-btn" onClick={() => setOppScore((v) => Math.min(3, v + 1))} aria-label="Increase opponent series score">+</button>
              </div>
            </div>
            <TeamMark name={opp.name} abbr={opp.abbr} size={34} />
          </div>
        </div>

        <div className="toolbar-divider" />

        <div className="side-select">
          <span className="micro-label">C9 side</span>
          <div className="segmented">
            <button className={c9Side === 'blue' ? 'is-active is-blue' : ''} onClick={() => setC9Side('blue')}>
              Blue side
            </button>
            <button className={c9Side === 'red' ? 'is-active is-red' : ''} onClick={() => setC9Side('red')}>
              Red side
            </button>
          </div>
        </div>

        <div className="toolbar-actions">
          <button className="btn btn-ghost btn-sm" onClick={handleUndo} disabled={state.actions.length === 0} title="Undo last action">
            <IconUndo size={15} /> Undo
          </button>
          <button className="btn btn-ghost btn-sm" onClick={handleResetGame} disabled={state.actions.length === 0} title="Clear current game">
            <IconReset size={15} /> Clear game
          </button>
          <button className="btn btn-ghost btn-sm" onClick={autoComplete} disabled={complete} title="Fill the remaining slots from historical tendencies">
            <IconBolt size={15} /> Auto-complete
          </button>
          <button className="btn btn-ghost btn-sm" onClick={exportDraft} title="Download a plain-text draft sheet">
            Export
          </button>
          <button className="btn btn-ghost btn-sm btn-danger-ghost" onClick={handleResetSeries} title="Reset series">
            Reset series
          </button>
        </div>
      </section>

      <div className="draft-layout">
        <section className="panel draft-board-panel">
          <div className="panel-head">
            <div>
              <span className="section-number">01</span>
              <h3>Draft board</h3>
            </div>
            <div className={`clock-pill${complete ? ' is-done' : ''}`}>
              {complete ? <IconCheck size={14} /> : <span className="pulse-dot" />}
              {onTheClockLabel}
            </div>
          </div>

          <div className="draft-board">
            {(['blue', 'red'] as const).map((side) => {
              const team = teamForSide(side);
              const isC9 = team.id === c9.id;
              const banSlots = DRAFT_ORDER.filter((s) => s.type === 'ban' && s.side === side);
              const pickSlots = DRAFT_ORDER.filter((s) => s.type === 'pick' && s.side === side);
              const findAction = (seq: number) => state.actions.find((a) => a.seq === seq);
              const sidePicks = picksForSide(state.actions, side);
              return (
                <div className={`board-side side-${side}`} key={side}>
                  <div className="board-team">
                    <TeamMark name={team.name} abbr={team.abbr} size={36} side={side} />
                    <div>
                      <strong>{team.name}</strong>
                      <span className="mono tiny">
                        {side.toUpperCase()} SIDE {isC9 ? '· C9' : ''}
                      </span>
                    </div>
                    {isC9 && <span className="pill pill-cyan tiny-pill">OUR TEAM</span>}
                  </div>

                  <div className="board-row-label">
                    <span>Bans</span>
                    <span className="mono tiny muted">{banSlots.filter((s) => findAction(s.seq)).length}/5</span>
                  </div>
                  <div className="ban-row">
                    {banSlots.map((s, i) => {
                      const a = findAction(s.seq);
                      const isActive = slot?.seq === s.seq;
                      return (
                        <div
                          key={s.seq}
                          className={`ban-slot${a ? ' is-filled' : ''}${isActive ? ' is-active' : ''}`}
                          title={a ? `${a.champ} banned` : `Ban ${i + 1}`}
                        >
                          {a ? (
                            <>
                              <ChampMark name={a.champ} size={26} />
                              <span>{a.champ}</span>
                            </>
                          ) : (
                            <span className="slot-ghost">B{i + 1}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="board-row-label">
                    <span>Picks</span>
                    <span className="mono tiny muted">{sidePicks.length}/5</span>
                  </div>
                  <div className="pick-list">
                    {pickSlots.map((s, i) => {
                      const a = findAction(s.seq);
                      const isActive = slot?.seq === s.seq;
                      const player = a ? playerForPick(a, state.actions) : null;
                      return (
                        <div
                          key={s.seq}
                          className={`pick-slot${a ? ' is-filled' : ''}${isActive ? ' is-active' : ''}`}
                        >
                          <span className="pick-index mono">{i + 1}</span>
                          {a ? (
                            <>
                              <ChampMark name={a.champ} size={38} />
                              <div className="pick-copy">
                                <strong>{a.champ}</strong>
                                <span className="mono tiny">
                                  {roleShort(a.role ?? roleOf(data, a.champ))}
                                  {player ? ` · ${player}` : ''}
                                </span>
                              </div>
                            </>
                          ) : (
                            <div className="pick-empty">
                              <span>{isActive ? 'ON THE CLOCK' : 'OPEN PICK'}</span>
                              {isActive && needRole && slot?.side === side && (
                                <em>Needs {needRole}</em>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="board-foot">
            {complete ? (
              seriesOver ? (
                <div className="complete-banner">
                  <div>
                    <strong>
                      {seriesWinner
                        ? `Series complete — ${seriesWinner} wins ${c9Score}-${oppScore}.`
                        : `Series complete — Game ${MAX_GAMES} is locked.`}
                    </strong>
                    <span className="muted small">
                      Export the final sheet or reset the series to start a new one.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="complete-banner">
                  <div>
                    <strong>Game {currentGame} draft is complete.</strong>
                    <span className="muted small">
                      Lock the game to move all 10 picks into the Fearless ban pool for Game {Math.min(MAX_GAMES, currentGame + 1)}.
                    </span>
                  </div>
                  <button className="btn btn-primary btn-sm" onClick={handleAdvance}>
                    <IconLock size={15} /> Lock game &amp; advance <IconArrow size={15} />
                  </button>
                </div>
              )
            ) : (
              <div className="board-hint">
                <IconInfo size={15} />
                <span>
                  Select an available champion from the pool to fill the highlighted slot. Fearless-banned champions
                  are locked for the rest of the series.
                </span>
              </div>
            )}
            {state.priorGames.length > 0 && (
              <div className="fearless-ledger">
                <span className="micro-label">Fearless ledger</span>
                {state.priorGames.map((pg) => (
                  <div className="ledger-game" key={pg.game}>
                    <span className="mono tiny">G{pg.game} removed</span>
                    <div className="ledger-champs">
                      {pg.picks.map((p) => (
                        <span className="ledger-chip" key={p}>
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="panel draft-pool-panel">
          <div className="panel-head">
            <div>
              <span className="section-number">02</span>
              <h3>Champion pool</h3>
            </div>
            <span className="mono tiny muted">
              {pool.length} available / {data.champions.length}
            </span>
          </div>

          <div className="pool-controls">
            <div className="search-box">
              <IconSearch size={15} />
              <input
                type="search"
                placeholder="Search champion…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search champion pool"
              />
            </div>
            <button
              className="sort-toggle mono tiny"
              onClick={() => setSortMode((m) => (m === 'presence' ? 'name' : 'presence'))}
              title="Toggle sort order"
            >
              Sort: {sortMode === 'presence' ? 'Presence' : 'A-Z'}
            </button>
          </div>

          <div className="role-chips" role="group" aria-label="Filter by role">
            {['All', ...data.roleOrder].map((r) => (
              <button
                key={r}
                className={`role-chip${roleFilter === r ? ' is-active' : ''}`}
                onClick={() => setRoleFilter(r)}
                aria-pressed={roleFilter === r}
                style={r !== 'All' ? { ['--role-color' as string]: ROLE_COLORS[r] ?? '#55d6ff' } : undefined}
              >
                {r === 'All' ? 'All roles' : roleShort(r)}
              </button>
            ))}
          </div>

          {slot?.type === 'pick' && needRole && (
            <div className="need-banner">
              <span className="mono tiny">ROLE NEED</span>
              <strong>{needRole}</strong>
              <span className="muted tiny">for {slot.side === 'blue' ? 'blue' : 'red'} side</span>
            </div>
          )}

          <div className="champ-grid">
            {pool.length === 0 && (
              <div className="empty-state">
                <IconSearch size={22} />
                <p>No available champions match that search.</p>
              </div>
            )}
            {pool.map((c) => (
              <button
                key={c.id}
                className={`champ-card${needRole && c.role === needRole && slot?.type === 'pick' ? ' is-need' : ''}`}
                onClick={() => handlePick(c.name)}
                title={`${c.name} · ${c.role} · ${Math.round(c.presence * 100)}% presence`}
              >
                <ChampMark name={c.name} size={36} />
                <span className="champ-copy">
                  <strong>{c.name}</strong>
                  <span className="champ-meta mono">
                    {roleShort(c.role)} <em>{Math.round(c.presence * 100)}%</em>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <aside className="draft-insights">
          <section className="panel prob-panel">
            <div className="panel-head">
              <div>
                <span className="section-number">03</span>
                <h3>Live win lean</h3>
              </div>
              <span className={`pill ${pickCount < 10 ? 'pill-amber' : 'pill-cyan'} tiny-pill`}>
                {pickCount < 10 ? `PROVISIONAL · ${pickCount}/10 PICKS` : 'FULL DRAFT'}
              </span>
            </div>
            <div className="prob-hero">
              <div>
                <span className="micro-label">Cloud9 Kia</span>
                <strong className={`prob-big mono ${c9WinProb >= 0.5 ? 'is-favored' : ''}`}>
                  {formatPercent(c9WinProb, 1)}
                </strong>
              </div>
              <div className="align-right">
                <span className="micro-label">{opp.name}</span>
                <strong className="prob-big mono prob-opp">{formatPercent(1 - c9WinProb, 1)}</strong>
              </div>
            </div>
            <ProbabilityBar leftPct={c9WinProb} height={12} />
            <div className="prob-breakdown">
              <div className="breakdown-row">
                <span>
                  Team Elo prior
                  <em className="mono">
                    {Math.round(prob.eloBlue)} vs {Math.round(prob.eloRed)}
                  </em>
                </span>
                <strong className="mono">{formatPercent(c9Prior, 1)}</strong>
              </div>
              <div className="breakdown-row">
                <span>
                  Draft picks so far
                  <em className="mono">
                    blue {prob.bluePickLogit >= 0 ? '+' : ''}{prob.bluePickLogit.toFixed(2)} · red {prob.redPickLogit >= 0 ? '+' : ''}{prob.redPickLogit.toFixed(2)}
                  </em>
                </span>
                <strong className={`mono ${c9WinProb - c9Prior >= 0 ? 'txt-green' : 'txt-red'}`}>
                  {c9WinProb - c9Prior >= 0 ? '+' : ''}{((c9WinProb - c9Prior) * 100).toFixed(1)} pts
                </strong>
              </div>
            </div>
            <p className="panel-note compact">
              {pickCount === 0
                ? 'No picks yet: this is the pre-draft Elo + side lean.'
                : pickCount < 10
                  ? 'Picks are still landing. Treat the number as a lean built from the picks already on the board, not a full-draft forecast.'
                  : 'All 10 picks are on the board. The lean combines each team\'s Elo rating, the side advantage and additive champion coefficients.'}
            </p>
            <button className="text-link" onClick={() => navigate('method')}>
              Model metrics &amp; calibration <IconArrow size={13} />
            </button>
          </section>

          <section className="panel suggest-panel">
            <div className="panel-head">
              <div>
                <span className="section-number">04</span>
                <h3>{slot ? `${onTheClockTeam?.abbr} tendency read` : 'Draft complete'}</h3>
              </div>
            </div>
            {suggestions && slot ? (
              <>
                <p className="suggest-sub">
                  Most frequent <strong>{slot.type === 'pick' ? 'picks' : 'bans'}</strong> by {suggestions.teamName} in{' '}
                  <strong>{suggestions.scope}</strong> ({suggestions.total} tracked).
                  {suggestions.total < 20 && <span className="warn-inline"> Small sample.</span>}
                </p>
                {suggestions.needRole && (
                  <div className="need-hint">
                    Roster need: <strong style={{ color: ROLE_COLORS[suggestions.needRole] }}>{suggestions.needRole}</strong>
                  </div>
                )}
                <div className="suggest-list">
                  {suggestions.items.map((item, i) => (
                    <button
                      key={item.champ}
                      className="suggest-row"
                      onClick={() => handlePick(item.champ)}
                      title={`Apply ${item.champ} to the current slot`}
                    >
                      <span className="suggest-rank mono">{i + 1}</span>
                      <ChampMark name={item.champ} size={34} />
                      <span className="suggest-copy">
                        <strong>{item.champ}</strong>
                        <span className="mono tiny">
                          {roleShort(item.role)} · {item.count}/{item.total} ({Math.round(item.rate * 100)}%)
                        </span>
                      </span>
                      {item.isNeed && <span className="need-tag">NEED</span>}
                      <IconArrow size={15} />
                    </button>
                  ))}
                  {suggestions.items.length === 0 && (
                    <p className="muted small">No tracked {slot.type}s left in the pool. Pick from the full champion pool.</p>
                  )}
                </div>
                <p className="panel-note compact">
                  Historical frequency, not a prescription. Click a row to place that champion on the board.
                </p>
              </>
            ) : seriesOver ? (
              <div className="complete-side">
                <IconCheck size={26} />
                <p>{seriesWinner ? `${seriesWinner} has won the series.` : `Best-of-${MAX_GAMES} series complete.`}</p>
                <span className="muted small">Export the final sheet or reset the series for a new opponent.</span>
              </div>
            ) : (
              <div className="complete-side">
                <IconCheck size={26} />
                <p>All 20 slots are filled.</p>
                <span className="muted small">Lock the game to carry these 10 picks into the next game&apos;s Fearless pool.</span>
                <button className="btn btn-primary btn-sm" onClick={handleAdvance}>
                  <IconLock size={15} /> Lock game &amp; advance
                </button>
              </div>
            )}
          </section>

          <section className="panel pool-math-panel">
            <div className="pool-math-grid">
              <div>
                <span className="micro-label">Full pool</span>
                <strong className="mono">{data.champions.length}</strong>
              </div>
              <div>
                <span className="micro-label">Fearless banned</span>
                <strong className="mono txt-amber">{state.priorPicks.length}</strong>
              </div>
              <div>
                <span className="micro-label">Available now</span>
                <strong className="mono txt-cyan">{Math.max(0, data.champions.length - unavailable.size)}</strong>
              </div>
            </div>
            <div className="pool-math-note">
              <span className="mono tiny">G{currentGame} pool</span>
              <span className="muted tiny">
                {currentGame === 1
                  ? 'No Fearless bans yet. Each locked game removes 10 more champions.'
                  : `${state.priorPicks.length} champions removed by picks in Games ${state.priorGames.map((p) => p.game).join(', ')}.`}
              </span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
