export type Role = 'Top' | 'Jungle' | 'Mid' | 'ADC' | 'Support' | 'Flex';
export type Side = 'blue' | 'red';
export type ActionType = 'ban' | 'pick';

export interface Champion {
  id: string;
  name: string;
  role: Role;
  games: number;
  picks: number;
  bans: number;
  wins: number;
  winRate: number;
  banRate: number;
  pickRate: number;
  presence: number;
  blueWinRate: number;
  redWinRate: number;
  blueGames: number;
  redGames: number;
  firstPick: number;
}

export interface MacroTeam {
  firstBlood: boolean;
  firstTower: boolean;
  firstDragon: boolean;
  firstDragonType: string | null;
  firstHerald: boolean;
  firstBaron: boolean;
  firstAtakhan: boolean;
  dragons: number;
  grubs: number;
  heralds: number;
  barons: number;
  atakhans: number;
  towers: number;
  kills: number;
  deaths: number;
  gold: number;
  goldDiff: number;
  visionPm: number;
  side: Side;
  teamId: string;
  teamName: string;
  won: boolean;
  timeline: Record<string, { sec: number; side: Side; label: string } | null | undefined>;
}

export interface DraftAction {
  seq: number;
  type: ActionType;
  side: Side;
  champ: string;
  player?: string | null;
  role?: Role;
}

export interface PickAction extends DraftAction {
  type: 'pick';
  player: string | null;
  role: Role;
}

export interface Game {
  id: string;
  series: string;
  date: string;
  startedAt?: string;
  patch: string;
  game: number;
  bestOf: number;
  blue: string;
  red: string;
  winner: Side;
  duration: number;
  draft: { actions: DraftAction[]; picks: PickAction[] };
  fearless: string[];
  macro: { blue: MacroTeam; red: MacroTeam };
}

export interface Series {
  id: string;
  date: string;
  event: string;
  stage: string;
  bestOf: number;
  teams: string[];
  teamNames: string[];
  winner: string | null;
  score: Record<string, number>;
  games: string[];
  patch: string;
}

export interface PlayerInfo {
  name: string;
  role: Role;
  games: number;
  champions: { champ: string; games: number }[];
}

export interface RecentSeries {
  seriesId: string;
  date: string;
  event: string;
  opponent: string;
  won: boolean;
  score: string;
}

export interface TeamMacro {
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

export interface Team {
  id: string;
  name: string;
  abbr: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  blueGames: number;
  blueWinRate: number;
  redGames: number;
  redWinRate: number;
  seriesCount: number;
  macro: TeamMacro;
  players: PlayerInfo[];
  recent: RecentSeries[];
}

export interface Model {
  type: string;
  version: string;
  trainedGames: number;
  champions: number;
  intercept: number;
  eloWeight: number;
  eloK: number;
  lambda: number;
  teamRatings: Record<string, number>;
  weights: Record<string, number>;
  topCoefficients: { champ: string; coef: number }[];
  metrics: {
    holdoutGames: number;
    holdoutAccuracy: number;
    holdoutLogLoss: number;
    holdoutBaselineAccuracy: number;
    holdoutBaselineLogLoss: number;
    cvAccuracy: number;
    cvLogLoss: number;
    cvBaselineLogLoss: number;
    trainAccuracy: number;
    blueWinRate: number;
  };
  calibration: { label: string; n: number; pred: number; actual: number }[];
  notes: string;
}

export interface Dataset {
  meta: {
    version: string;
    generatedAt: string;
    source: string;
    synthetic: boolean;
    licenseNotice: string;
    counts: {
      series: number;
      games: number;
      teams: number;
      champions: number;
      patches: string[];
      dateStart: string;
      dateEnd: string;
      fearlessRepeatGames: number;
      missingFullStates: number;
    };
  };
  champions: Champion[];
  teams: Team[];
  games: Game[];
  series: Series[];
  model: Model;
  roleOrder: Role[];
}

export type WindowKey = 'all' | '2026';
export type Route = 'command' | 'draft' | 'scout' | 'macro' | 'method';

export interface DraftState {
  actions: DraftAction[];
  priorPicks: string[];
  priorGames: { game: number; picks: string[] }[];
}

export interface DraftSlot {
  seq: number;
  type: ActionType;
  side: Side;
  label: string;
}
