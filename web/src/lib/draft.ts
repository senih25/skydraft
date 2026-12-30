import type { ActionType, Champion, DraftAction, DraftSlot, DraftState, Side } from '../types';

/** A Fearless Draft series is a Best-of-5: at most five games, each with its own 20-slot draft. */
export const MAX_GAMES = 5;

/**
 * Standard professional League of Legends draft order (verified against every complete
 * draft in the GRID 2025-2026 corpus: 20 actions = 10 bans + 10 picks).
 */
export const DRAFT_ORDER: { seq: number; type: ActionType; side: Side }[] = [
  { seq: 1, type: 'ban', side: 'blue' },
  { seq: 2, type: 'ban', side: 'red' },
  { seq: 3, type: 'ban', side: 'blue' },
  { seq: 4, type: 'ban', side: 'red' },
  { seq: 5, type: 'ban', side: 'blue' },
  { seq: 6, type: 'ban', side: 'red' },
  { seq: 7, type: 'pick', side: 'blue' },
  { seq: 8, type: 'pick', side: 'red' },
  { seq: 9, type: 'pick', side: 'red' },
  { seq: 10, type: 'pick', side: 'blue' },
  { seq: 11, type: 'pick', side: 'blue' },
  { seq: 12, type: 'pick', side: 'red' },
  { seq: 13, type: 'ban', side: 'red' },
  { seq: 14, type: 'ban', side: 'blue' },
  { seq: 15, type: 'ban', side: 'red' },
  { seq: 16, type: 'ban', side: 'blue' },
  { seq: 17, type: 'pick', side: 'red' },
  { seq: 18, type: 'pick', side: 'blue' },
  { seq: 19, type: 'pick', side: 'blue' },
  { seq: 20, type: 'pick', side: 'red' },
];

export function slotForStep(actions: DraftAction[]): DraftSlot | null {
  const next = DRAFT_ORDER[actions.length];
  if (!next) return null;
  return {
    ...next,
    label: `${next.side === 'blue' ? 'Blue' : 'Red'} ${next.type === 'ban' ? 'ban' : 'pick'} ${next.seq}`,
  };
}

export function pickNumberForSlot(slot: Pick<DraftSlot, 'type' | 'side' | 'seq'>): string {
  if (slot.type !== 'pick') {
    const banSeq = slot.seq <= 6 ? slot.seq : slot.seq - 12;
    const n = Math.ceil(banSeq / 2);
    return `B${n}`;
  }
  const pickIndex = DRAFT_ORDER.filter((s) => s.type === 'pick' && s.side === slot.side && s.seq <= slot.seq).length;
  return `P${pickIndex}`;
}

/** Current-game consumed champions (bans + picks). */
export function consumedThisGame(actions: DraftAction[]): Set<string> {
  return new Set(actions.map((a) => a.champ));
}

/** Fearless unavailable = prior-game picks + current-game bans/picks. */
export function unavailableSet(state: DraftState): Set<string> {
  const set = new Set<string>(state.priorPicks);
  for (const a of state.actions) set.add(a.champ);
  return set;
}

export function isChampionAvailable(state: DraftState, champion: string): boolean {
  if (state.priorPicks.includes(champion)) return false;
  return !state.actions.some((a) => a.champ === champion);
}

export interface ApplyResult {
  ok: boolean;
  state?: DraftState;
  error?: string;
}

/** Apply one ban/pick to the next slot. Fearless-banned and already used champions are rejected. */
export function applyAction(state: DraftState, champion: string, role?: Champion['role']): ApplyResult {
  const slot = slotForStep(state.actions);
  if (!slot) return { ok: false, error: 'Draft is complete. Advance to the next game or reset.' };
  if (state.priorPicks.includes(champion)) {
    return { ok: false, error: `${champion} was picked in an earlier game and is Fearless-banned.` };
  }
  if (state.actions.some((a) => a.champ === champion)) {
    return { ok: false, error: `${champion} is already banned or picked in this game.` };
  }
  const action: DraftAction = {
    seq: slot.seq,
    type: slot.type,
    side: slot.side,
    champ: champion,
    ...(slot.type === 'pick' ? { role: role ?? 'Flex', player: null } : {}),
  };
  return { ok: true, state: { ...state, actions: [...state.actions, action] } };
}

export function undoAction(state: DraftState): DraftState {
  return { ...state, actions: state.actions.slice(0, -1) };
}

export function resetGame(state: DraftState): DraftState {
  return { ...state, actions: [] };
}

/** True when all 20 slots are filled and exactly 10 picks were made. */
export function isGameComplete(state: DraftState): boolean {
  return state.actions.length === 20 && state.actions.filter((a) => a.type === 'pick').length === 10;
}

/**
 * Lock the current game and advance the series. Only picks carry over: under Fearless
 * Draft, champions picked in any previous game of the series are globally banned.
 */
export function advanceGame(state: DraftState, currentGame: number): ApplyResult {
  if (currentGame >= MAX_GAMES) {
    return { ok: false, error: `Game ${MAX_GAMES} is the last game of a Best-of-5 series. Reset the series to start again.` };
  }
  if (!isGameComplete(state)) {
    return { ok: false, error: 'Finish all 10 bans and 10 picks before advancing.' };
  }
  const picks = state.actions.filter((a) => a.type === 'pick').map((a) => a.champ);
  return {
    ok: true,
    state: {
      priorPicks: Array.from(new Set([...state.priorPicks, ...picks])),
      priorGames: [...state.priorGames, { game: currentGame, picks }],
      actions: [],
    },
  };
}

export function resetSeries(): DraftState {
  return { actions: [], priorPicks: [], priorGames: [] };
}

/** True when Game 5 is fully drafted; there is no Game 6 in a Best-of-5 series. */
export function isSeriesComplete(state: DraftState, currentGame: number): boolean {
  return currentGame >= MAX_GAMES && isGameComplete(state);
}

export function picksForSide(actions: DraftAction[], side: Side): DraftAction[] {
  return actions.filter((a) => a.type === 'pick' && a.side === side);
}

export function bansForSide(actions: DraftAction[], side: Side): DraftAction[] {
  return actions.filter((a) => a.type === 'ban' && a.side === side);
}

/** Filled composition roles for a side (used to surface the next role need). */
export function filledRoles(actions: DraftAction[], side: Side): Set<string> {
  return new Set(picksForSide(actions, side).map((a) => a.role ?? 'Flex'));
}

export function missingRole(actions: DraftAction[], side: Side, roleOrder: string[]): string | null {
  const filled = filledRoles(actions, side);
  return roleOrder.find((r) => !filled.has(r)) ?? null;
}
