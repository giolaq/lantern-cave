import type { DeedId, DeedView, RankView } from './lore.ts';
import type { ThemeId } from './themes.ts';

export type Tiles = {
  floor: number[];
  wall: number[];
  /** Deep water among the floor: a dark water tile costs 2 light. */
  water: number[];
};

/** Light an explorer left on a tile for the next one to pick up. */
export type LampView = {
  idx: number;
  light: number;
  by: string;
  mine: boolean;
};

export type LampResponse = {
  type: 'lamp';
  lamp: LampView;
  /** The explorer's light after leaving the lamp. */
  light: number;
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
  /** The smaller second relic that wakes once the main one is found. */
  echo: boolean;
};

export type GameEvent =
  | { type: 'flask'; idx: number; light: number }
  | {
      type: 'relic';
      region: number;
      /** First explorer ever to reach this relic. */
      first: boolean;
      /** The six-hour watch this explorer was first in, earning the bonus. */
      watch: 'night' | 'dawn' | 'day' | 'dusk' | null;
    }
  | { type: 'deed'; id: DeedId; score: number }
  | { type: 'echo'; region: number; first: boolean }
  | { type: 'lamp'; idx: number; light: number; by: string }
  /** A shade touched the explorer on the way to `idx`, draining `light`. */
  | { type: 'shade'; idx: number; light: number };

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
  /** Their Snoovatar image, when they have one. */
  avatar: string | null;
};

export type Community = {
  /** Trodden floor tiles across the open regions. */
  mapped: number;
  /** Total floor tiles across the open regions. */
  total: number;
  explorersToday: number;
  /** Today's shared goal: light enough of today's region to warm tomorrow's lanterns. */
  goal: {
    /** Tiles walked in today's region so far. */
    mapped: number;
    needed: number;
    /** Extra light everyone gets tomorrow if the goal is met. */
    light: number;
    /** True when yesterday's goal was met, so today's lanterns are warmer. */
    warmedToday: boolean;
  };
};

/** What happened to a returning explorer's work since they last played. */
export type AwayReport = {
  /** Explorers who walked trails this player lit. */
  trailWalkers: number;
  /** Explorers who took up this player's lamps since the last visit. */
  lampTakers: string[];
  /** New kindles on this player's signs. */
  kindles: number;
  /** True when the community met yesterday's goal, so lanterns hold more light today. */
  goalMet: boolean;
  goalLight: number;
  /** True when this week's streak shield is covering a missed day. */
  shielded: boolean;
  /** Score earned from all of the above. */
  score: number;
};

/** True while the explorer still needs to learn that kind of step. */
export type WalkLessons = { dark: boolean; trail: boolean };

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
  /** Shown once a day to a returning explorer, when there is news. */
  away: AwayReport | null;
  /** True when this week's streak shield is still unused. */
  shieldReady: boolean;
  walkLessons: WalkLessons;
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
  lamps: LampView[];
  /** False once today's lamp has been left. */
  canLamp: boolean;
  /** Shades in the open regions. Their position at any moment comes from shadeTileAt. */
  shades: { route: number[]; offset: number }[];
  /** The server's clock when this was sent, so shades move in step with it. */
  serverNow: number;
  others: OtherView[];
  deeds: DeedView[];
  /** False once today's sign has been placed. */
  canSign: boolean;
  /** Who first lit the tile the player stands on, when it was someone else. */
  trailBy: string | null;
  /** How the cave looks today. */
  theme: ThemeId;
  inscription: Inscription | null;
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
  lamps: LampView[];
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

export type JoinResponse = {
  type: 'join';
};

export type ShareResponse = {
  type: 'share';
  text: string;
};

export type LeaderRow = {
  name: string;
  score: number;
  avatar: string | null;
};

export type ResultResponse = {
  type: 'result';
  tilesToday: number;
  /** Today's lantern size, before flasks and kindling. */
  maxLight: number;
  score: number;
  rank: number;
  explorers: number;
  streak: number;
  bestStreak: number;
  /** True when this week's streak shield is still unused. */
  shieldReady: boolean;
  relicToday: boolean;
  relicFoundBy: string | null;
  /** Explorers who walked a trail this player lit, today. */
  trailWalkers: number;
  /** Explorers who picked up this player's lamps this week. */
  lampCarriers: string[];
  /** True when the player can still leave today's lamp. */
  canLamp: boolean;
  /** Light left in the lantern now. */
  light: number;
  community: Community;
  leaders: LeaderRow[];
  todayRegion: string;
  tomorrowRegion: string | null;
  /** UTC midnight that ends the descent represented by this snapshot. */
  resetsAt: number;
  msToReset: number;
  deeds: DeedView[];
  title: RankView;
  /** True once the player has saved activity for this descent and can share. */
  started: boolean;
  /** True once today's result has been posted as a comment. */
  shared: boolean;
  /** True once the player joined the subreddit from the game. */
  joined: boolean;
  /** The subreddit the game runs in, for the Join button. Null outside Reddit. */
  subreddit: string | null;
  /** The shape of today's walk as emoji, without positions. Empty before the first step. */
  route: string;
  /** The snapshot of current progress available to share. */
  shareText: string;
};

export type SummaryResponse = {
  type: 'summary';
  /** Available when this post precedes today's published descent. */
  todayUrl: string | null;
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
  /** Kindles received across your signs this expedition. */
  signKindles: number;
  theme: ThemeId;
  inscription: Inscription | null;
  /** True for someone who has never lit a tile, or is logged out: the splash explains the game. */
  newcomer: boolean;
  /** Lit tiles of today's region as [x, y] inside the region, for the map preview. Never unlit floor. */
  trail: [number, number][];
};

export type RecapRegion = {
  name: string;
  accent: string;
  /** Who reached the relic first, or null if nobody did. */
  relicBy: string | null;
  relicByAvatar: string | null;
  mapped: number;
  total: number;
};

export type RecapExplorer = {
  name: string;
  avatar: string | null;
  /** Tiles they were the first to light. */
  tiles: number;
};

/** One week of the cave, for the recap post. */
export type RecapResponse = {
  type: 'recap';
  week: number;
  /** False while the week is still being explored. */
  final: boolean;
  /** Regions open so far (all seven once the week is over). */
  open: number;
  /** Tiles somebody walked, in the order of the region they belong to. */
  trod: number[];
  /** Floor nobody reached. Only sent once the week is over. */
  unwalked: number[];
  relics: number[];
  regions: RecapRegion[];
  explorers: number;
  mapped: number;
  total: number;
  /** Top scorers of the week. */
  leaders: LeaderRow[];
  /** Who lit the most new tiles. */
  cartographers: RecapExplorer[];
  /** The most-kindled sign, if any sign was kindled. */
  topSign: { phrase: string; by: string; kindles: number } | null;
  /** Link to today's descent, when the subreddit has one. */
  todayUrl: string | null;
};

/** Yesterday's top comment, carved at today's entrance. */
export type Inscription = {
  text: string;
  by: string;
};

export type ErrorResponse = {
  type: 'error';
  message: string;
};
