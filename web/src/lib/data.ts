import type {
  Champion,
  Dataset,
  DraftAction,
  Game,
  Model,
  Role,
  Series,
  Side,
  Team,
  WindowKey,
} from '../types';

export const C9_ID = '47351';

export const MACRO_METRICS = [
  { key: 'firstBlood', label: 'First Blood', short: 'FB', type: 'rate', blurb: 'Gets the opening kill' },
  { key: 'firstTower', label: 'First Tower', short: 'FT', type: 'rate', blurb: 'Takes the first turret' },
  { key: 'firstDragon', label: 'First Dragon', short: 'FD', type: 'rate', blurb: 'Secures the first drake' },
  { key: 'firstHerald', label: 'First Herald', short: 'FH', type: 'rate', blurb: 'Kills the Rift Herald first' },
  { key: 'firstBaron', label: 'First Baron', short: 'FBAR', type: 'rate', blurb: 'Takes the first Baron Nashor' },
  { key: 'visionPm', label: 'Vision / min', short: 'VIS', type: 'vision', blurb: 'Team vision score per minute' },
] as const;

export type MacroMetricKey = (typeof MACRO_METRICS)[number]['key'];

export function teamById(data: Dataset, id: string): Team | undefined {
  return data.teams.find((t) => t.id === id);
}

export function teamName(data: Dataset, id: string): string {
  return teamById(data, id)?.name ?? id;
}

export function championById(data: Dataset, name: string): Champion | undefined {
  return data.champions.find((c) => c.name === name);
}

export function roleOf(data: Dataset, champ: string): Role {
  return championById(data, champ)?.role ?? 'Flex';
}

export function teamRating(model: Model, teamId: string): number {
  return model.teamRatings[teamId] ?? 1500;
}

export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x))));
}

export function windowStart(window: WindowKey): string | null {
  return window === '2026' ? '2026-01-01' : null;
}

export function gamesForTeam(data: Dataset, teamId: string, window: WindowKey = 'all'): Game[] {
  const start = windowStart(window);
  return data.games.filter(
    (g) => (g.blue === teamId || g.red === teamId) && (!start || g.date >= start),
  );
}

export function sideOfGame(g: Game, teamId: string): Side {
  return g.blue === teamId ? 'blue' : 'red';
}

export function opponentIdOfGame(g: Game, teamId: string): string {
  return g.blue === teamId ? g.red : g.blue;
}

export interface H2H {
  series: number;
  games: number;
  winsA: number;
  winsB: number;
  seriesWinsA: number;
  seriesWinsB: number;
  meetings: { id: string; date: string; event: string; scoreA: number; scoreB: number; winner: 'A' | 'B' }[];
}

export function headToHead(data: Dataset, teamA: string, teamB: string): H2H {
  const meetings: H2H['meetings'] = [];
  let games = 0;
  let winsA = 0;
  let winsB = 0;
  let seriesWinsA = 0;
  let seriesWinsB = 0;
  const series = data.series
    .filter((s) => s.teams.includes(teamA) && s.teams.includes(teamB))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const s of series) {
    const sa = s.score[teamA] ?? 0;
    const sb = s.score[teamB] ?? 0;
    winsA += sa;
    winsB += sb;
    if (s.winner === teamA) seriesWinsA += 1;
    else if (s.winner === teamB) seriesWinsB += 1;
    games += sa + sb;
    meetings.push({ id: s.id, date: s.date, event: s.event, scoreA: sa, scoreB: sb, winner: s.winner === teamA ? 'A' : 'B' });
  }
  return { series: series.length, games, winsA, winsB, seriesWinsA, seriesWinsB, meetings };
}

export interface GameNumberStats {
  game: number;
  games: number;
  wins: number;
  winRate: number;
  picks: { champ: string; count: number }[];
  bans: { champ: string; count: number }[];
}

export interface ChampTally {
  picks: number;
  wins: number;
  firstPicks: number;
  bansMade: number;
  bannedByOpp: number;
}

export interface TeamDraftStats {
  teamId: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  series: number;
  blueGames: number;
  blueWins: number;
  blueWinRate: number;
  redGames: number;
  redWins: number;
  redWinRate: number;
  tallies: Record<string, ChampTally>;
  byGame: GameNumberStats[];
  pickByGame: Record<number, Record<string, number>>;
  banByGame: Record<number, Record<string, number>>;
  g1Picks: Record<string, number>;
}

function bump(rec: Record<string, number>, key: string, by = 1) {
  rec[key] = (rec[key] ?? 0) + by;
}

function topRecord(rec: Record<string, number>, n = 6): { champ: string; count: number }[] {
  return Object.entries(rec)
    .map(([champ, count]) => ({ champ, count }))
    .sort((a, b) => b.count - a.count || a.champ.localeCompare(b.champ))
    .slice(0, n);
}

export function teamDraftStats(data: Dataset, teamId: string, window: WindowKey = 'all'): TeamDraftStats {
  const games = gamesForTeam(data, teamId, window).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  const tallies: Record<string, ChampTally> = {};
  const pickByGame: Record<number, Record<string, number>> = {};
  const banByGame: Record<number, Record<string, number>> = {};
  const g1Picks: Record<string, number> = {};
  let wins = 0;
  let blueGames = 0;
  let blueWins = 0;
  let redGames = 0;
  let redWins = 0;
  const byGameMap = new Map<number, { games: number; wins: number }>();
  const series = new Set<string>();
  for (const g of games) {
    series.add(g.series);
    const side = sideOfGame(g, teamId);
    const won = g.winner === side;
    if (won) wins += 1;
    if (side === 'blue') {
      blueGames += 1;
      if (won) blueWins += 1;
    } else {
      redGames += 1;
      if (won) redWins += 1;
    }
    const gn = g.game;
    pickByGame[gn] ??= {};
    banByGame[gn] ??= {};
    const bg = byGameMap.get(gn) ?? { games: 0, wins: 0 };
    bg.games += 1;
    if (won) bg.wins += 1;
    byGameMap.set(gn, bg);
    for (const a of g.draft.actions) {
      const t = (tallies[a.champ] ??= { picks: 0, wins: 0, firstPicks: 0, bansMade: 0, bannedByOpp: 0 });
      if (a.side === side) {
        if (a.type === 'ban') {
          t.bansMade += 1;
          bump(banByGame[gn], a.champ);
        } else {
          t.picks += 1;
          if (won) t.wins += 1;
          if (a.seq === 7 || a.seq === 8) t.firstPicks += 1;
          bump(pickByGame[gn], a.champ);
          if (gn === 1) bump(g1Picks, a.champ);
        }
      } else if (a.type === 'ban') {
        t.bannedByOpp += 1;
      }
    }
  }
  const byGame: GameNumberStats[] = [1, 2, 3, 4, 5].map((gn) => {
    const bg = byGameMap.get(gn) ?? { games: 0, wins: 0 };
    return {
      game: gn,
      games: bg.games,
      wins: bg.wins,
      winRate: bg.games ? bg.wins / bg.games : 0,
      picks: topRecord(pickByGame[gn] ?? {}, 5),
      bans: topRecord(banByGame[gn] ?? {}, 5),
    };
  });
  return {
    teamId,
    games: games.length,
    wins,
    losses: games.length - wins,
    winRate: games.length ? wins / games.length : 0,
    series: series.size,
    blueGames,
    blueWins,
    blueWinRate: blueGames ? blueWins / blueGames : 0,
    redGames,
    redWins,
    redWinRate: redGames ? redWins / redGames : 0,
    tallies,
    byGame,
    pickByGame,
    banByGame,
    g1Picks,
  };
}

export interface ChampRow {
  champ: string;
  role: Role;
  picks: number;
  pickRate: number;
  wins: number;
  losses: number;
  winRate: number;
  smoothedWinRate: number;
  firstPicks: number;
  firstPickRate: number;
  bannedByOpp: number;
  banRespect: number;
  winRateWithout: number;
  swing: number;
  banPriority: number;
}

export function championRows(data: Dataset, stats: TeamDraftStats): ChampRow[] {
  const total = Math.max(1, stats.games);
  const rows: ChampRow[] = [];
  for (const [champ, t] of Object.entries(stats.tallies)) {
    if (t.picks === 0 && t.bannedByOpp === 0) continue;
    const role = roleOf(data, champ);
    const winRate = t.picks ? t.wins / t.picks : 0;
    const smoothedWinRate = (t.wins + 2.5) / (t.picks + 5);
    const firstPickRate = t.picks ? t.firstPicks / t.picks : 0;
    const withoutGames = stats.games - t.picks;
    const winRateWithout = withoutGames > 0 ? (stats.wins - t.wins) / withoutGames : 0.5;
    const pickRate = t.picks / total;
    const banPriority = t.picks >= 3 ? pickRate * smoothedWinRate * (1 + 0.35 * firstPickRate) * 100 : 0;
    rows.push({
      champ,
      role,
      picks: t.picks,
      pickRate,
      wins: t.wins,
      losses: t.picks - t.wins,
      winRate,
      smoothedWinRate,
      firstPicks: t.firstPicks,
      firstPickRate,
      bannedByOpp: t.bannedByOpp,
      banRespect: t.bannedByOpp / total,
      winRateWithout,
      swing: t.picks ? winRate - winRateWithout : 0,
      banPriority,
    });
  }
  return rows.sort((a, b) => b.picks - a.picks || b.wins - a.wins || a.champ.localeCompare(b.champ));
}

export function banTargets(data: Dataset, stats: TeamDraftStats, minPicks = 3): ChampRow[] {
  return championRows(data, stats)
    .filter((r) => r.picks >= minPicks)
    .sort((a, b) => b.banPriority - a.banPriority || b.picks - a.picks);
}

export interface MacroAverages {
  teamId?: string;
  games: number;
  firstBlood: number;
  firstTower: number;
  firstDragon: number;
  firstHerald: number;
  firstBaron: number;
  firstAtakhan: number;
  dragons: number;
  grubs: number;
  heralds: number;
  barons: number;
  atakhans: number;
  towers: number;
  kills: number;
  deaths: number;
  goldDiff: number;
  visionPm: number;
  gold: number;
}

const MACRO_RATE_KEYS = ['firstBlood', 'firstTower', 'firstDragon', 'firstHerald', 'firstBaron', 'firstAtakhan'] as const;
const MACRO_AVG_KEYS = ['dragons', 'grubs', 'heralds', 'barons', 'atakhans', 'towers', 'kills', 'deaths', 'goldDiff', 'visionPm', 'gold'] as const;

export function teamMacro(data: Dataset, teamId: string, window: WindowKey = 'all'): MacroAverages {
  const games = gamesForTeam(data, teamId, window);
  const n = games.length;
  const out: MacroAverages = {
    teamId, games: n, firstBlood: 0, firstTower: 0, firstDragon: 0, firstHerald: 0, firstBaron: 0, firstAtakhan: 0,
    dragons: 0, grubs: 0, heralds: 0, barons: 0, atakhans: 0, towers: 0, kills: 0, deaths: 0, goldDiff: 0, visionPm: 0, gold: 0,
  };
  for (const g of games) {
    const side = sideOfGame(g, teamId);
    const m = g.macro[side];
    for (const k of MACRO_RATE_KEYS) out[k] += m[k] ? 1 : 0;
    for (const k of MACRO_AVG_KEYS) out[k] += Number(m[k] ?? 0);
  }
  if (n > 0) {
    for (const k of MACRO_RATE_KEYS) out[k] /= n;
    for (const k of MACRO_AVG_KEYS) out[k] /= n;
  }
  return out;
}

/** League-wide baseline from every team-side row in the selected window. */
export function leagueMacro(data: Dataset, window: WindowKey = 'all'): MacroAverages {
  const start = windowStart(window);
  const out: MacroAverages = {
    games: 0, firstBlood: 0, firstTower: 0, firstDragon: 0, firstHerald: 0, firstBaron: 0, firstAtakhan: 0,
    dragons: 0, grubs: 0, heralds: 0, barons: 0, atakhans: 0, towers: 0, kills: 0, deaths: 0, goldDiff: 0, visionPm: 0, gold: 0,
  };
  for (const g of data.games) {
    if (start && g.date < start) continue;
    for (const side of ['blue', 'red'] as const) {
      const m = g.macro[side];
      out.games += 1;
      for (const k of MACRO_RATE_KEYS) out[k] += m[k] ? 1 : 0;
      for (const k of MACRO_AVG_KEYS) out[k] += Number(m[k] ?? 0);
    }
  }
  if (out.games > 0) {
    for (const k of MACRO_RATE_KEYS) out[k] /= out.games;
    for (const k of MACRO_AVG_KEYS) out[k] /= out.games;
  }
  return out;
}

export function macroValue(avg: MacroAverages, metric: MacroMetricKey): number {
  return metric === 'visionPm' ? avg.visionPm : (avg[metric] as number);
}

/** Percentile rank (0-100) of a team's macro metric against all teams with >= minGames. */
export function macroPercentile(
  data: Dataset,
  teamId: string,
  metric: MacroMetricKey,
  window: WindowKey = 'all',
  minGames = 20,
): number {
  const values: { id: string; value: number }[] = [];
  for (const t of data.teams) {
    if (t.games < minGames) continue;
    const avg = teamMacro(data, t.id, window);
    if (avg.games === 0) continue;
    values.push({ id: t.id, value: macroValue(avg, metric) });
  }
  const mine = values.find((v) => v.id === teamId);
  if (!mine || values.length < 2) return 50;
  const below = values.filter((v) => v.value < mine.value).length;
  const equal = values.filter((v) => v.value === mine.value).length;
  return Math.round(((below + 0.5 * equal) / values.length) * 100);
}

export interface ProbabilityResult {
  logit: number;
  pBlue: number;
  priorLogit: number;
  priorPBlue: number;
  bluePickLogit: number;
  redPickLogit: number;
  eloBlue: number;
  eloRed: number;
  picksApplied: number;
}

/**
 * Provisional win probability from team Elo prior + additive champion coefficients.
 * Partial drafts intentionally show the lean of the picks made so far.
 */
export function draftProbability(
  model: Model,
  blueTeamId: string,
  redTeamId: string,
  actions: Pick<DraftAction, 'side' | 'champ' | 'type'>[],
): ProbabilityResult {
  const eloBlue = teamRating(model, blueTeamId);
  const eloRed = teamRating(model, redTeamId);
  const priorLogit = model.intercept + model.eloWeight * ((eloBlue - eloRed) / 400);
  let bluePickLogit = 0;
  let redPickLogit = 0;
  let picksApplied = 0;
  for (const a of actions) {
    if (a.type !== 'pick') continue;
    picksApplied += 1;
    const coef = model.weights[a.champ] ?? 0;
    if (a.side === 'blue') bluePickLogit += coef;
    else redPickLogit += coef;
  }
  const logit = priorLogit + bluePickLogit - redPickLogit;
  return {
    logit,
    pBlue: sigmoid(logit),
    priorLogit,
    priorPBlue: sigmoid(priorLogit),
    bluePickLogit,
    redPickLogit,
    eloBlue,
    eloRed,
    picksApplied,
  };
}

export interface FearlessProfile {
  games: number;
  g1: GameNumberStats;
  g3plusGames: number;
  g3plusWins: number;
  g3plusWinRate: number;
  avgUnavailableG2: number;
  avgUnavailableG3: number;
  avgUnavailableG5: number;
  poolAtGame: { game: number; games: number; avgUnavailable: number }[];
  topG1Picks: { champ: string; count: number }[];
  topLatePicks: { champ: string; count: number }[];
  seriesWithG3: number;
  lateWinsAfterSeriesStart: number;
}

export function fearlessProfile(data: Dataset, teamId: string, window: WindowKey = 'all'): FearlessProfile {
  const games = gamesForTeam(data, teamId, window);
  const stats = teamDraftStats(data, teamId, window);
  const g1 = stats.byGame[0];
  const late = games.filter((g) => g.game >= 3);
  const lateWins = late.filter((g) => g.winner === sideOfGame(g, teamId)).length;
  const poolAtGame = [1, 2, 3, 4, 5].map((gn) => {
    const sub = games.filter((g) => g.game === gn);
    const avg = sub.length ? sub.reduce((s, g) => s + g.fearless.length, 0) / sub.length : 0;
    return { game: gn, games: sub.length, avgUnavailable: avg };
  });
  const latePickCounter: Record<string, number> = {};
  for (const g of late) {
    const side = sideOfGame(g, teamId);
    for (const p of g.draft.picks) {
      if (p.side === side) bump(latePickCounter, p.champ);
    }
  }
  const seriesWithG3 = new Set(games.filter((g) => g.game >= 3).map((g) => g.series)).size;
  return {
    games: games.length,
    g1,
    g3plusGames: late.length,
    g3plusWins: lateWins,
    g3plusWinRate: late.length ? lateWins / late.length : 0,
    avgUnavailableG2: poolAtGame[1]?.avgUnavailable ?? 0,
    avgUnavailableG3: poolAtGame[2]?.avgUnavailable ?? 0,
    avgUnavailableG5: poolAtGame[4]?.avgUnavailable ?? 0,
    poolAtGame,
    topG1Picks: topRecord(stats.g1Picks, 5),
    topLatePicks: topRecord(latePickCounter, 5),
    seriesWithG3,
    lateWinsAfterSeriesStart: lateWins,
  };
}

export interface ScoutBriefCard {
  id: string;
  kind: 'ban' | 'fearless' | 'macro' | 'side';
  label: string;
  headline: string;
  body: string;
  evidence: string;
  page: 'scout' | 'macro' | 'draft';
}

export function buildScoutBrief(
  data: Dataset,
  c9Id: string,
  oppId: string,
  window: WindowKey = 'all',
): ScoutBriefCard[] {
  const oppName = teamName(data, oppId);
  const oppTeam = teamById(data, oppId);
  const c9Team = teamById(data, c9Id);
  const oppStats = teamDraftStats(data, oppId, window);
  const targets = banTargets(data, oppStats);
  const fear = fearlessProfile(data, oppId, window);
  const macroC9 = teamMacro(data, c9Id, window);
  const macroOpp = teamMacro(data, oppId, window);
  const league = leagueMacro(data, window);
  const cards: ScoutBriefCard[] = [];

  if (targets.length > 0) {
    const t = targets[0];
    cards.push({
      id: 'ban',
      kind: 'ban',
      label: 'Ban priority',
      headline: `${t.champ} is ${oppName}'s top draft threat`,
      body: `Picked in ${t.picks} of ${oppStats.games} games (${Math.round(t.pickRate * 100)}%) with a ${Math.round(
        t.winRate * 100,
      )}% win rate when picked (${t.wins}-${t.losses}). ${t.firstPicks} first-pick selections.`,
      evidence: `${t.picks} picks · ${t.wins}W-${t.losses}L · priority score ${Math.round(t.banPriority)} / 100`,
      page: 'scout',
    });
  }

  if (fear.topG1Picks.length > 0) {
    const top = fear.topG1Picks[0];
    const topNames = fear.topG1Picks.slice(0, 3).map((p) => p.champ).join(', ');
    const lateLabel = fear.g3plusGames > 0
      ? `${Math.round(fear.g3plusWinRate * 100)}% in Game 3+ (${fear.g3plusWins}-${fear.g3plusGames - fear.g3plusWins})`
      : 'no Game 3+ sample yet';
    cards.push({
      id: 'fearless',
      kind: 'fearless',
      label: 'Fearless pressure',
      headline: `${oppName} leans on ${top.champ} in Game 1`,
      body: `Their Game 1 comfort picks: ${topNames}. By Game 3 an average of ${fear.avgUnavailableG3.toFixed(
        0,
      )} champions are already removed by Fearless Draft. ${oppName} is ${lateLabel}.`,
      evidence: `${fear.g1.games} Game 1 games · ${fear.g3plusGames} Game 3+ games · ${fear.g1.games} Game 1s tracked`,
      page: 'scout',
    });
  }

  const macroPairs: { key: MacroMetricKey; label: string; format: (v: number) => string; delta: number }[] = [
    { key: 'firstDragon', label: 'First Dragon', format: (v) => `${Math.round(v * 100)}%`, delta: macroC9.firstDragon - macroOpp.firstDragon },
    { key: 'firstBlood', label: 'First Blood', format: (v) => `${Math.round(v * 100)}%`, delta: macroC9.firstBlood - macroOpp.firstBlood },
    { key: 'firstTower', label: 'First Tower', format: (v) => `${Math.round(v * 100)}%`, delta: macroC9.firstTower - macroOpp.firstTower },
    { key: 'firstHerald', label: 'First Herald', format: (v) => `${Math.round(v * 100)}%`, delta: macroC9.firstHerald - macroOpp.firstHerald },
    { key: 'firstBaron', label: 'First Baron', format: (v) => `${Math.round(v * 100)}%`, delta: macroC9.firstBaron - macroOpp.firstBaron },
  ];
  macroPairs.sort((a, b) => b.delta - a.delta);
  const bestMacro = macroPairs[0];
  const worstMacro = macroPairs[macroPairs.length - 1];
  if (bestMacro) {
    const lg = macroValue(league, bestMacro.key);
    const lead = bestMacro.delta >= 0 ? 'C9 edge' : `${oppName} edge`;
    const chosen = bestMacro.delta >= 0 ? bestMacro : worstMacro;
    cards.push({
      id: 'macro',
      kind: 'macro',
      label: 'Macro lever',
      headline: `${chosen.label}: ${lead} is the number to attack`,
      body: `C9 averages ${chosen.format(macroValue(macroC9, chosen.key))} on ${chosen.label} versus ${oppName}'s ${chosen.format(
        macroValue(macroOpp, chosen.key),
      )} (league average ${chosen.format(lg)}). Delta: ${chosen.delta >= 0 ? '+' : ''}${Math.round(
        chosen.delta * 100,
      )} points.`,
      evidence: `${macroC9.games} C9 games · ${macroOpp.games} ${oppName} games`,
      page: 'macro',
    });
  }

  if (oppTeam && c9Team) {
    const oppBlue = oppTeam.blueWinRate;
    const oppRed = oppTeam.redWinRate;
    const c9Blue = c9Team.blueWinRate;
    const c9Red = c9Team.redWinRate;
    const oppSide = oppBlue >= oppRed ? 'blue' : 'red';
    cards.push({
      id: 'side',
      kind: 'side',
      label: 'Side selection',
      headline: `${oppName} is stronger on ${oppSide} side`,
      body: `${oppName} wins ${Math.round(oppBlue * 100)}% on blue (${oppTeam.blueGames} games) and ${Math.round(
        oppRed * 100,
      )}% on red (${oppTeam.redGames} games). C9: ${Math.round(c9Blue * 100)}% blue vs ${Math.round(c9Red * 100)}% red.`,
      evidence: `All 2025-2026 games · Elo ${Math.round(teamRating(data.model, oppId))} vs C9 ${Math.round(
        teamRating(data.model, c9Id),
      )}`,
      page: 'scout',
    });
  }

  return cards;
}

export function recentSeriesFor(data: Dataset, teamId: string, n = 6, window: WindowKey = 'all'): {
  id: string;
  date: string;
  event: string;
  opponent: string;
  won: boolean;
  score: string;
}[] {
  const start = windowStart(window);
  return data.series
    .filter((s) => s.teams.includes(teamId) && (!start || s.date >= start))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, n)
    .map((s) => {
      const oppId = s.teams.find((t) => t !== teamId) ?? '';
      const gf = s.score[teamId] ?? 0;
      const ga = s.score[oppId] ?? 0;
      return {
        id: s.id,
        date: s.date,
        event: s.event,
        opponent: teamName(data, oppId),
        won: s.winner === teamId,
        score: `${gf}-${ga}`,
      };
    });
}

export function seriesForTeam(data: Dataset, teamId: string): Series[] {
  return data.series.filter((s) => s.teams.includes(teamId));
}

/** Most recent games for a team, newest first. */
export function recentGamesFor(data: Dataset, teamId: string, n = 6, window: WindowKey = 'all'): Game[] {
  return gamesForTeam(data, teamId, window)
    .slice()
    .sort((a, b) => ((a.startedAt ?? a.date) < (b.startedAt ?? b.date) ? 1 : -1))
    .slice(0, n);
}

/** Teams ordered for the opponent picker: most games first, Cloud9 excluded. */
export function opponentTeams(data: Dataset, c9Id: string): Team[] {
  return data.teams.filter((t) => t.id !== c9Id).sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}

export function formatPercent(x: number, digits = 0): string {
  return `${(x * 100).toFixed(digits)}%`;
}

export function formatSignedPercent(x: number, digits = 0): string {
  const v = x * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

export function formatNumber(x: number, digits = 1): string {
  return x.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function macroDeltaLabel(key: MacroMetricKey, c9: MacroAverages, opp: MacroAverages): string {
  if (key === 'visionPm') {
    const d = c9.visionPm - opp.visionPm;
    return `${d >= 0 ? '+' : ''}${d.toFixed(2)} / min`;
  }
  const d = (c9[key] as number) - (opp[key] as number);
  return `${d >= 0 ? '+' : ''}${Math.round(d * 100)} pts`;
}

export function ordinal(n: number): string {
  const v = Math.round(n);
  const mod100 = v % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${v}th`;
  switch (v % 10) {
    case 1: return `${v}st`;
    case 2: return `${v}nd`;
    case 3: return `${v}rd`;
    default: return `${v}th`;
  }
}
