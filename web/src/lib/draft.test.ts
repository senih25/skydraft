import { describe, expect, it } from 'vitest';
import {
  DRAFT_ORDER,
  MAX_GAMES,
  advanceGame,
  applyAction,
  isChampionAvailable,
  isGameComplete,
  isSeriesComplete,
  resetGame,
  resetSeries,
  slotForStep,
  undoAction,
  unavailableSet,
} from './draft';
import type { DraftState } from '../types';

const empty: DraftState = { actions: [], priorPicks: [], priorGames: [] };

function fillDraft(state: DraftState, prefix: string): DraftState {
  let s = state;
  for (let i = 0; i < 20; i += 1) {
    const slot = slotForStep(s.actions);
    if (!slot) break;
    const champ = `${prefix}${i}`;
    const res = applyAction(s, champ, 'Mid');
    if (!res.ok || !res.state) throw new Error(res.error);
    s = res.state;
  }
  return s;
}

describe('Fearless draft order', () => {
  it('has 20 slots: 10 bans, 10 picks', () => {
    expect(DRAFT_ORDER).toHaveLength(20);
    expect(DRAFT_ORDER.filter((s) => s.type === 'ban')).toHaveLength(10);
    expect(DRAFT_ORDER.filter((s) => s.type === 'pick')).toHaveLength(10);
  });

  it('matches the standard LoL side pattern verified against GRID feeds', () => {
    const pattern = DRAFT_ORDER.map((s) => `${s.side[0]}${s.type[0]}`).join(',');
    expect(pattern).toBe(
      [
        'bb', 'rb', 'bb', 'rb', 'bb', 'rb',
        'bp', 'rp', 'rp', 'bp', 'bp', 'rp',
        'rb', 'bb', 'rb', 'bb',
        'rp', 'bp', 'bp', 'rp',
      ].join(','),
    );
  });

  it('assigns picks and bans to the right side', () => {
    expect(slotForStep([])).toMatchObject({ seq: 1, type: 'ban', side: 'blue' });
    const afterSix = fillTo(6);
    expect(slotForStep(afterSix.actions)).toMatchObject({ seq: 7, type: 'pick', side: 'blue' });
    const afterSixteen = fillTo(16);
    expect(slotForStep(afterSixteen.actions)).toMatchObject({ seq: 17, type: 'pick', side: 'red' });
  });
});

function fillTo(n: number): DraftState {
  let s = empty;
  for (let i = 0; i < n; i += 1) {
    const res = applyAction(s, `Champ${i}`, 'Top');
    if (!res.ok || !res.state) throw new Error(res.error);
    s = res.state;
  }
  return s;
}

describe('availability and Fearless carry-over', () => {
  it('rejects a champion already banned or picked in the same game', () => {
    const s1 = applyAction(empty, 'Ahri', 'Mid');
    expect(s1.ok).toBe(true);
    const s2 = applyAction(s1.state!, 'Ahri', 'Mid');
    expect(s2.ok).toBe(false);
    expect(s2.error).toContain('already');
  });

  it('rejects champions picked in an earlier game of the series', () => {
    const state: DraftState = { actions: [], priorPicks: ['Yunara', 'Rumble'], priorGames: [{ game: 1, picks: ['Yunara', 'Rumble'] }] };
    expect(isChampionAvailable(state, 'Yunara')).toBe(false);
    expect(isChampionAvailable(state, 'Ahri')).toBe(true);
    const res = applyAction(state, 'Yunara', 'ADC');
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Fearless');
  });

  it('unavailableSet combines prior picks and current actions', () => {
    const state = fillTo(4);
    const next: DraftState = { ...state, priorPicks: ['Lulu'] };
    const un = unavailableSet(next);
    expect(un.has('Lulu')).toBe(true);
    expect(un.has('Champ0')).toBe(true);
    expect(un.size).toBe(5);
  });

  it('undo removes only the last action and does not touch prior picks', () => {
    const state: DraftState = { ...fillTo(3), priorPicks: ['Yunara'] };
    const undone = undoAction(state);
    expect(undone.actions).toHaveLength(2);
    expect(undone.actions.map((a) => a.champ)).toEqual(['Champ0', 'Champ1']);
    expect(undone.priorPicks).toEqual(['Yunara']);
  });
});

describe('series progression', () => {
  it('refuses to advance before all 20 slots are filled', () => {
    const res = advanceGame(fillTo(19), 1);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Finish');
  });

  it('carries picks (not bans) into the Fearless pool on advance', () => {
    const filled = fillDraft(empty, 'G1-');
    expect(isGameComplete(filled)).toBe(true);
    const res = advanceGame(filled, 1);
    expect(res.ok).toBe(true);
    const next = res.state!;
    expect(next.actions).toHaveLength(0);
    expect(next.priorPicks).toHaveLength(10);
    expect(next.priorGames).toEqual([{ game: 1, picks: expect.any(Array) }]);
    expect(next.priorPicks).toContain('G1-6'); // first pick slot
    expect(next.priorPicks).not.toContain('G1-0'); // ban slot
  });

  it('blocks a Game 1 pick when Game 2 begins', () => {
    const g1 = advanceGame(fillDraft(empty, 'G1-'), 1).state!;
    const blocked = applyAction(g1, 'G1-7', 'Mid');
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('Fearless');
    const allowed = applyAction(g1, 'G2-Fresh', 'Mid');
    expect(allowed.ok).toBe(true);
  });

  it('accumulates pools across games and resets cleanly', () => {
    const g1 = advanceGame(fillDraft(empty, 'G1-'), 1).state!;
    const g2 = advanceGame(fillDraft(g1, 'G2-'), 2).state!;
    expect(g2.priorPicks).toHaveLength(20);
    expect(g2.priorGames.map((p) => p.game)).toEqual([1, 2]);
    expect(resetGame(g2)).toEqual({ ...g2, actions: [] });
    expect(resetSeries()).toEqual({ actions: [], priorPicks: [], priorGames: [] });
  });

  it('ends a Best-of-5 series after Game 5 instead of starting a Game 6', () => {
    expect(MAX_GAMES).toBe(5);
    let state = empty;
    for (let game = 1; game <= 4; game += 1) {
      const res = advanceGame(fillDraft(state, `G${game}-`), game);
      expect(res.ok).toBe(true);
      state = res.state!;
    }
    expect(state.priorPicks).toHaveLength(40);
    expect(state.priorGames.map((g) => g.game)).toEqual([1, 2, 3, 4]);

    const game5 = fillDraft(state, 'G5-');
    expect(isGameComplete(game5)).toBe(true);
    expect(isSeriesComplete(game5, 5)).toBe(true);
    expect(isSeriesComplete(fillDraft(empty, 'G4-'), 4)).toBe(false);
    expect(isSeriesComplete(fillTo(19), 5)).toBe(false);

    const blocked = advanceGame(game5, 5);
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('Best-of-5');
  });

  it('keeps all 40 earlier-game picks Fearless-banned in Game 5', () => {
    let state = empty;
    for (let game = 1; game <= 4; game += 1) {
      state = advanceGame(fillDraft(state, `G${game}-`), game).state!;
    }
    for (let game = 1; game <= 4; game += 1) {
      const repeat = applyAction(state, `G${game}-6`, 'Mid');
      expect(repeat.ok).toBe(false);
      expect(repeat.error).toContain('Fearless');
    }
    const fresh = applyAction(state, 'G5-Fresh', 'Mid');
    expect(fresh.ok).toBe(true);
  });
});
