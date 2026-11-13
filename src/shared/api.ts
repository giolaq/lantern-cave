import type { DeedId, DeedView, RankView } from './lore.ts';
import type { ThemeId } from './themes.ts';

export type Tiles = {
  floor: number[];
  wall: number[];
};

/** Where the lantern flame leans: 0 = east, counting clockwise in eighths. null = no pull. */
export type Hint = {
  dir: number | null;
  near: boolean;
};

export type RelicView = {
  idx: number;
  region: number;
  foundBy: string | null;
};

export type GameEvent =
  | { type: 'flask'; idx: number; light: number }
  | { type: 'relic'; region: number; first: boolean }
  | { type: 'deed'; id: DeedId; score: number };

/** A sign left on the map by an explorer, with a phrase from SIGN_PHRASES. */
export type SignView = {
  idx: number;
  phrase: number;
  by: string;
  kindles: number;
  mine: boolean;
  /** True when this player has already kindled it. */
  kindled: boolean;
};

/** Where another explorer stopped today. */
export type OtherView = {
  name: string;
  pos: number;
};

export type Community = {
  /** Trodden floor tiles across the open regions. */
  mapped: number;
  /** Total floor tiles across the open regions. */
  total: number;
  explorersToday: number;
};

export type SessionResponse = {
  type: 'session';
  username: string;
  loggedIn: boolean;
  week: number;
  dayIdx: number;
  msToReset: number;
  pos: number;
  light: number;
  maxLight: number;
  firstVisit: boolean;
  done: boolean;
  tiles: Tiles;
  /** Every tile anyone has walked this expedition. */
  trod: number[];
  /** Tiles first walked today, by anyone. */
  fresh: number[];
  flasks: number[];
  relics: RelicView[];
  hint: Hint;
  community: Community;
  streak: number;
  signs: SignView[];
  others: OtherView[];
  deeds: DeedView[];
  /** False once today's sign has been placed. */
  canSign: boolean;
  /** Who first lit the tile the player stands on, when it was someone else. */
  trailBy: string | null;
  /** How the cave looks today. */
  theme: ThemeId;
};

export type StepRequest = {
  path: number[];
};

export type StepResponse = {
  type: 'step';
  pos: number;
  light: number;
  tiles: Tiles;
  trodNew: number[];
  flasks: number[];
  relics: RelicView[];
  events: GameEvent[];
  hint: Hint;
  /** True when the server stopped the walk early (out of light or an illegal step). */
  stopped: boolean;
  signs: SignView[];
  deeds: DeedView[];
  trailBy: string | null;
};

export type SignRequest = {
  phrase: number;
};

export type SignResponse = {
  type: 'sign';
  sign: SignView;
  deeds: DeedView[];
  events: GameEvent[];
};

export type KindleRequest = {
  idx: number;
};

export type KindleResponse = {
  type: 'kindle';
  idx: number;
  kindles: number;
  light: number;
};

/** A moderator's test refill of today's lantern. */
export type RefillResponse = {
  type: 'refill';
  light: number;
  maxLight: number;
};

export type ShareResponse = {
  type: 'share';
  text: string;
};

export type LeaderRow = {
  name: string;
  score: number;
};

export type ResultResponse = {
  type: 'result';
  tilesToday: number;
  score: number;
  rank: number;
  explorers: number;
  streak: number;
  bestStreak: number;
  relicToday: boolean;
  relicFoundBy: string | null;
  community: Community;
  leaders: LeaderRow[];
  todayRegion: string;
  tomorrowRegion: string | null;
  msToReset: number;
  deeds: DeedView[];
  title: RankView;
  /** True once today's result has been posted as a comment. */
  shared: boolean;
};

export type SummaryResponse = {
  type: 'summary';
  week: number;
  dayIdx: number;
  regionName: string;
  regionBlurb: string;
  community: Community;
  light: number | null;
  streak: number;
  msToReset: number;
  /** Null when logged out. */
  rankTitle: string | null;
  relicFoundBy: string | null;
  deedsDone: number;
  theme: ThemeId;
};

export type ErrorResponse = {
  type: 'error';
  message: string;
};
