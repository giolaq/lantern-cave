import type {
  AwayReport,
  Community,
  GameEvent,
  Hint,
  KindleResponse,
  LampResponse,
  LampView,
  RefillResponse,
  LeaderRow,
  OtherView,
  RecapExplorer,
  RecapRegion,
  RecapResponse,
  RelicView,
  ResultResponse,
  SessionResponse,
  SignResponse,
  SignView,
  StepResponse,
  SummaryResponse,
  Tiles,
} from '../../shared/api.ts';
import {
  type Cave,
  type CaveDate,
  REGION_COUNT,
  REGION_H,
  WATER_COST,
  caveDate,
  generateCave,
  idxX,
  idxY,
  isAdjacent,
  regionOf,
  ringAround,
} from '../../shared/cave.ts';
import {
  DEED_LABELS,
  DEED_TILES,
  type DeedId,
  type DeedView,
  SIGN_PHRASES,
  deedsFor,
  rankFor,
} from '../../shared/lore.ts';
import { regionInfo, themeFor } from '../../shared/themes.ts';
import { FLASK_LIGHT, MAX_PATH, STEP_MS } from '../../shared/walk.ts';
import {
  SHADE_DAMAGE,
  SHADE_GRACE_MS,
  shadeTouches,
} from '../../shared/shades.ts';
import { inscriptionFor } from './inscription.ts';
import type { Store } from './store.ts';

export const BASE_LIGHT = 30;
/** Quiet subreddits get more light so one explorer can still make progress. */
export const QUIET_LIGHT = 60;
export const QUIET_THRESHOLD = 10;
/** Share of a region's floor the community must light in its day to warm tomorrow's lanterns. */
export const GOAL_SHARE = 0.4;
/** Extra light for everyone the day after the community reaches its goal. */
export const GOAL_LIGHT = 10;
export { FLASK_LIGHT };
export const RELIC_SCORE = 10;
export const DEED_SCORE = 5;
/** Kindling a sign warms both sides: score for its author, light for the reader. */
export const KINDLE_SCORE = 2;
export const KINDLE_LIGHT = 1;
/** Score for reaching today's echo relic, which wakes once the main relic is found. */
export const ECHO_SCORE = 5;
/** The most light one lamp can hold. */
export const LAMP_MAX = 15;
/** Score for the explorer whose lamp someone picks up. */
export const LAMP_SCORE = 5;
/** Extra score for the first explorer to reach today's relic in each six-hour watch. */
export const FIRST_BONUS = 10;
/** Score for each explorer who walks a trail you lit, once per walker per day. */
export const TRAIL_SCORE = 2;
const WATCH_NAMES = ['night', 'dawn', 'day', 'dusk'] as const;
/** The six-hour watch (UTC) a moment falls in, so the first-finder bonus is not won by one time zone. */
export const watchOf = (nowMs: number): (typeof WATCH_NAMES)[number] =>
  WATCH_NAMES[Math.floor((new Date(nowMs).getUTCHours() % 24) / 6)] ?? 'night';
const MAX_OTHERS = 12;

/**
 * Shade hits can be switched off for tests and checks of other rules, which
 * walk on fixed clocks and would otherwise meet shades by chance.
 */
export const shadeRules = { enabled: true };

/** A rule the player ran into. The message is safe to show them. */
export class GameError extends Error {}

export type Player = {
  /** Stable Reddit user id, or null when logged out. */
  id: string | null;
  name: string;
};

const caves = new Map<number, Cave>();

/**
 * The cave for an expedition. Its seed is a random value kept in Redis, so
 * nobody can rebuild the map from the public source code.
 */
export const caveOf = async (store: Store, week: number): Promise<Cave> => {
  const cached = caves.get(week);
  if (cached) {
    const seed = await store.hGet('seeds', String(week));
    if (seed === cached.seed) return cached;
  }
  await store.hSetNX('seeds', String(week), crypto.randomUUID());
  const seed = (await store.hGet('seeds', String(week))) ?? `fallback-${week}`;
  const cave = generateCave(seed);
  caves.set(week, cave);
  // Only this week is ever needed; keep the cache tiny.
  if (caves.size > 3) caves.delete(caves.keys().next().value as number);
  return cave;
};

export const keys = {
  journey: (day: number, id: string) => `journey:${day}:${id}`,
  trod: (week: number) => `w:${week}:trod`,
  fresh: (week: number, day: number) => `w:${week}:d:${day}:fresh`,
  relics: (week: number) => `w:${week}:relics`,
  /** Region -> first explorer to reach that region's echo relic. */
  echoes: (week: number) => `w:${week}:echoes`,
  /** Tile -> `light|id|name` of a lamp left there. One lamp per tile per week. */
  lamps: (week: number) => `w:${week}:lamps`,
  /** Tile -> name of the explorer who picked up the lamp there. */
  lampsTaken: (week: number) => `w:${week}:lamps-taken`,
  /** Field `${region}:${watch}` -> first explorer to reach that relic in that watch. */
  watches: (week: number) => `w:${week}:watches`,
  leaders: (week: number) => `w:${week}:leaders`,
  names: () => `names`,
  /** Username -> user id, so trail owners can be credited. */
  ids: () => `ids`,
  /** Walker id -> '1' for everyone who walked this explorer's trails today. */
  trailWalkers: (day: number, id: string) => `d:${day}:trail:${id}`,
  explorers: (day: number) => `d:${day}:explorers`,
  player: (day: number, id: string) => `d:${day}:p:${id}`,
  streak: (id: string) => `streak:${id}`,
  life: (id: string) => `life:${id}`,
  signs: (week: number) => `w:${week}:signs`,
  kindles: (week: number) => `w:${week}:kindles`,
  kindled: (week: number) => `w:${week}:kindled`,
  /** Username -> Snoovatar URL, or '' when they have none. */
  avatars: () => `avatars`,
};

/** Drops a cached cave so the next call builds it from the stored seed. */
export const forgetCave = (week: number): void => {
  caves.delete(week);
};

/** True when this explorer's Snoovatar has already been looked up. */
export const avatarKnown = async (
  store: Store,
  name: string
): Promise<boolean> => (await store.hGet(keys.avatars(), name)) !== undefined;

export const rememberAvatar = async (
  store: Store,
  name: string,
  url: string | null
): Promise<void> => {
  await store.hSet(keys.avatars(), { [name]: url ?? '' });
};

const avatarsOf = async (
  store: Store,
  names: string[]
): Promise<(string | null)[]> =>
  names.length === 0
    ? []
    : (await store.hMGet(keys.avatars(), names)).map((url) => url || null);

type DayState = {
  pos: number;
  light: number;
  maxLight: number;
  tiles: number;
  flasks: number[];
  relic: boolean;
  /** True once today's echo relic is reached. */
  echo: boolean;
  done: boolean;
  started: boolean;
  /** Deeds already rewarded today. */
  deeds: DeedId[];
  /** True once today's sign is placed. */
  sign: boolean;
  /** True once today's lamp is left. */
  lamp: boolean;
  /** When a shade last drained this explorer, in ms since the epoch. */
  hitAt: number;
  shared: boolean;
  /** Today's walk, one letter per step: d dark, f free, o flask, r relic, e echo, l lamp. */
  log: string;
};

const MAX_LOG = 400;
const ROUTE_CELLS = 12;
const ROUTE_EMOJI: Record<string, string> = {
  r: '💎',
  e: '✨',
  l: '🕯️',
  o: '🛢️',
  d: '🟨',
  f: '⬛',
};

/**
 * The shape of a day's walk in at most twelve emoji: dark pushes, free trails,
 * flasks and the relic, in order. It never says where anything is.
 */
export const routeCard = (log: string): string => {
  if (log.length === 0) return '';
  const cells = Math.min(ROUTE_CELLS, log.length);
  let out = '';
  for (let c = 0; c < cells; c++) {
    const chunk = log.slice(
      Math.floor((c * log.length) / cells),
      Math.floor(((c + 1) * log.length) / cells)
    );
    const dark = [...chunk].filter((ch) => ch === 'd').length;
    const key = chunk.includes('r')
      ? 'r'
      : chunk.includes('e')
      ? 'e'
      : chunk.includes('l')
      ? 'l'
      : chunk.includes('o')
      ? 'o'
      : dark * 2 >= chunk.length
      ? 'd'
      : 'f';
    out += ROUTE_EMOJI[key];
  }
  return out;
};

const parseList = (s: string | undefined): number[] =>
  s ? s.split(',').filter(Boolean).map(Number) : [];

/** Floor tiles anyone has walked in one region of one week. */
const regionMapped = async (
  store: Store,
  week: number,
  region: number
): Promise<number> => {
  const trod = await store.hGetAll(keys.trod(week));
  let n = 0;
  for (const idx of Object.keys(trod))
    if (regionOf(Number(idx)) === region) n++;
  return n;
};

const goalNeeded = (cave: Cave, region: number): number =>
  Math.ceil((cave.floorCounts[region] as number) * GOAL_SHARE);

/** True when yesterday's explorers lit enough of yesterday's region. Monday looks back at last week's deepest region. */
const goalMetYesterday = async (
  store: Store,
  date: CaveDate
): Promise<boolean> => {
  const week = date.dayIdx === 0 ? date.week - 1 : date.week;
  const region = date.dayIdx === 0 ? REGION_COUNT - 1 : date.dayIdx - 1;
  // A week nobody opened has no seed; do not create one just to look back.
  if (!(await store.hGet('seeds', String(week)))) return false;
  const cave = await caveOf(store, week);
  return (await regionMapped(store, week, region)) >= goalNeeded(cave, region);
};

const maxLightFor = async (store: Store, date: CaveDate): Promise<number> => {
  const [yesterday, warmed] = await Promise.all([
    store.zCard(keys.explorers(date.dayNum - 1)),
    goalMetYesterday(store, date),
  ]);
  return (
    (yesterday < QUIET_THRESHOLD ? QUIET_LIGHT : BASE_LIGHT) +
    (warmed ? GOAL_LIGHT : 0)
  );
};

const loadDay = async (
  store: Store,
  cave: Cave,
  date: CaveDate,
  id: string | null
): Promise<DayState> => {
  const raw = id ? await store.hGetAll(keys.player(date.dayNum, id)) : {};
  const fallbackPos = cave.entries[date.dayIdx] as number;
  if (raw.maxLight === undefined) {
    const maxLight = await maxLightFor(store, date);
    return {
      pos: fallbackPos,
      light: maxLight,
      maxLight,
      tiles: 0,
      flasks: [],
      relic: false,
      echo: false,
      done: false,
      started: false,
      deeds: [],
      sign: false,
      lamp: false,
      hitAt: 0,
      shared: false,
      log: '',
    };
  }
  return {
    pos: Number(raw.pos ?? fallbackPos),
    light: Number(raw.light ?? 0),
    maxLight: Number(raw.maxLight),
    tiles: Number(raw.tiles ?? 0),
    flasks: parseList(raw.flasks),
    relic: raw.relic === '1',
    echo: raw.echo === '1',
    done: raw.done === '1',
    started: true,
    deeds: (raw.deeds ?? '').split(',').filter(Boolean) as DeedId[],
    sign: raw.sign === '1',
    lamp: raw.lamp === '1',
    hitAt: Number(raw.hitAt ?? 0),
    shared: raw.shared === '1',
    log: raw.log ?? '',
  };
};

const saveDay = async (
  store: Store,
  date: CaveDate,
  id: string,
  s: DayState
): Promise<void> => {
  await store.hSet(keys.player(date.dayNum, id), {
    pos: String(s.pos),
    light: String(s.light),
    maxLight: String(s.maxLight),
    tiles: String(s.tiles),
    flasks: s.flasks.join(','),
    relic: s.relic ? '1' : '0',
    echo: s.echo ? '1' : '0',
    done: s.done ? '1' : '0',
    deeds: s.deeds.join(','),
    sign: s.sign ? '1' : '0',
    lamp: s.lamp ? '1' : '0',
    hitAt: String(s.hitAt),
    shared: s.shared ? '1' : '0',
    log: s.log.slice(0, MAX_LOG),
  });
};

const deedViews = (date: CaveDate, s: DayState): DeedView[] =>
  deedsFor(date.dayNum, date.dayIdx === REGION_COUNT - 1).map((id) => ({
    id,
    label: DEED_LABELS[id],
    done: s.deeds.includes(id),
  }));

/** Marks any deed that has just been met and returns the score it earned. */
const settleDeeds = (
  date: CaveDate,
  s: DayState,
  events: GameEvent[]
): number => {
  const met: Record<DeedId, boolean> = {
    relic: s.relic,
    tiles: s.tiles >= DEED_TILES,
    flask: s.flasks.length > 0,
    depth: idxY(s.pos) === (date.dayIdx + 1) * REGION_H - 1,
    sign: s.sign,
  };
  let score = 0;
  for (const id of deedsFor(date.dayNum, date.dayIdx === REGION_COUNT - 1)) {
    if (!met[id] || s.deeds.includes(id)) continue;
    s.deeds.push(id);
    score += DEED_SCORE;
    events.push({ type: 'deed', id, score: DEED_SCORE });
  }
  return score;
};

const parseSign = (raw: string): { phrase: number; by: string; id: string } => {
  const [phrase, id, ...name] = raw.split('|');
  return { phrase: Number(phrase), id: id ?? '', by: name.join('|') };
};

const visibleSigns = async (
  store: Store,
  date: CaveDate,
  seen: Set<number>,
  id: string | null
): Promise<SignView[]> => {
  const all = await store.hGetAll(keys.signs(date.week));
  const visible = Object.keys(all)
    .map(Number)
    .filter((i) => seen.has(i) && isOpen(i, date));
  if (visible.length === 0) return [];
  const fields = visible.map(String);
  const [counts, mineKindled] = await Promise.all([
    store.hMGet(keys.kindles(date.week), fields),
    id
      ? store.hMGet(
          keys.kindled(date.week),
          fields.map((f) => `${f}:${id}`)
        )
      : Promise.resolve(fields.map(() => null)),
  ]);
  return visible.map((idx, n) => {
    const sign = parseSign(all[String(idx)] as string);
    return {
      idx,
      phrase: sign.phrase,
      by: sign.by,
      kindles: Number(counts[n] ?? 0),
      mine: sign.id === id,
      kindled: mineKindled[n] !== null,
    };
  });
};

/** Where today's other explorers stopped, if the player can see that far. */
const othersFor = async (
  store: Store,
  date: CaveDate,
  seen: Set<number>,
  id: string | null
): Promise<OtherView[]> => {
  const recent = await store.zRange(
    keys.explorers(date.dayNum),
    0,
    MAX_OTHERS,
    {
      reverse: true,
      by: 'rank',
    }
  );
  const ids = recent.map((m) => m.member).filter((m) => m !== id);
  if (ids.length === 0) return [];
  const [names, positions] = await Promise.all([
    store.hMGet(keys.names(), ids),
    Promise.all(ids.map((m) => store.hGet(keys.player(date.dayNum, m), 'pos'))),
  ]);
  const visible: { name: string; pos: number }[] = [];
  ids.forEach((_, n) => {
    const pos = positions[n];
    if (pos === undefined || !seen.has(Number(pos))) return;
    visible.push({ name: names[n] ?? 'someone', pos: Number(pos) });
  });
  const avatars = await avatarsOf(
    store,
    visible.map((o) => o.name)
  );
  return visible.map((o, n) => ({ ...o, avatar: avatars[n] ?? null }));
};

const trailOwner = (
  name: string | null | undefined,
  player: Player
): string | null => (name && name !== player.name ? name : null);

const isOpen = (idx: number, date: CaveDate): boolean =>
  regionOf(idx) <= date.dayIdx;

/** Splits revealed tiles into floor and rock, hiding anything in a region that is still closed. */
const classify = (
  cave: Cave,
  date: CaveDate,
  indices: Iterable<number>
): Tiles => {
  const tiles: Tiles = { floor: [], wall: [], water: [] };
  for (const i of indices) {
    if (!isOpen(i, date)) continue;
    (cave.floor[i] === 1 ? tiles.floor : tiles.wall).push(i);
    if (cave.floor[i] !== 1) continue;
    if (cave.water.has(i)) tiles.water.push(i);
  }
  return tiles;
};

type Lamp = { light: number; id: string; by: string };

const parseLamp = (raw: string): Lamp => {
  const [light, id, ...name] = raw.split('|');
  return { light: Number(light), id: id ?? '', by: name.join('|') };
};

/** Lamps still waiting on tiles the explorer can see. */
const visibleLamps = async (
  store: Store,
  date: CaveDate,
  seen: Set<number>,
  id: string | null
): Promise<LampView[]> => {
  const [all, taken] = await Promise.all([
    store.hGetAll(keys.lamps(date.week)),
    store.hGetAll(keys.lampsTaken(date.week)),
  ]);
  const out: LampView[] = [];
  for (const [tile, raw] of Object.entries(all)) {
    const idx = Number(tile);
    if (!seen.has(idx) || !isOpen(idx, date) || taken[tile] !== undefined)
      continue;
    const lamp = parseLamp(raw);
    out.push({ idx, light: lamp.light, by: lamp.by, mine: lamp.id === id });
  }
  return out;
};

const revealAround = (indices: Iterable<number>): Set<number> => {
  const seen = new Set<number>();
  for (const i of indices) for (const r of ringAround(i)) seen.add(r);
  return seen;
};

const hintFor = (cave: Cave, date: CaveDate, s: DayState): Hint => {
  if (s.relic && s.echo) return { dir: null, near: false };
  // After the relic, the flame turns to its echo.
  const relic = (s.relic ? cave.echoes : cave.relics)[date.dayIdx] as number;
  const dx = idxX(relic) - idxX(s.pos);
  const dy = idxY(relic) - idxY(s.pos);
  if (dx === 0 && dy === 0) return { dir: null, near: true };
  const eighth = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return { dir: (eighth + 8) % 8, near: Math.abs(dx) + Math.abs(dy) <= 6 };
};

const visibleItems = async (
  store: Store,
  cave: Cave,
  date: CaveDate,
  seen: Set<number>,
  s: DayState
): Promise<{ flasks: number[]; relics: RelicView[] }> => {
  const flasks: number[] = [];
  const relics: RelicView[] = [];
  const [found, echoes] = await Promise.all([
    store.hGetAll(keys.relics(date.week)),
    store.hGetAll(keys.echoes(date.week)),
  ]);
  for (let r = 0; r <= date.dayIdx; r++) {
    for (const f of cave.flasks[r] as number[]) {
      if (seen.has(f) && !s.flasks.includes(f)) flasks.push(f);
    }
    const relic = cave.relics[r] as number;
    const foundBy = found[String(r)] ?? null;
    if (seen.has(relic))
      relics.push({ idx: relic, region: r, foundBy, echo: false });
    const echo = cave.echoes[r] as number;
    if (foundBy && seen.has(echo))
      relics.push({
        idx: echo,
        region: r,
        foundBy: echoes[String(r)] ?? null,
        echo: true,
      });
  }
  return { flasks, relics };
};

const communityFor = async (
  store: Store,
  cave: Cave,
  date: CaveDate
): Promise<Community> => {
  let total = 0;
  for (let r = 0; r <= date.dayIdx; r++) total += cave.floorCounts[r] as number;
  const [mapped, explorersToday, today, warmed] = await Promise.all([
    store.hLen(keys.trod(date.week)),
    store.zCard(keys.explorers(date.dayNum)),
    regionMapped(store, date.week, date.dayIdx),
    goalMetYesterday(store, date),
  ]);
  return {
    mapped: Math.min(mapped, total),
    total,
    explorersToday,
    goal: {
      mapped: today,
      needed: goalNeeded(cave, date.dayIdx),
      light: GOAL_LIGHT,
      warmedToday: warmed,
    },
  };
};

/**
 * One missed day a week does not break a streak: the week's shield covers it.
 * True when the shield is still unused this week and the gap is exactly one missed day.
 */
const shieldCovers = (raw: Record<string, string>, date: CaveDate): boolean =>
  date.dayNum - Number(raw.last ?? -10) === 2 &&
  Number(raw.shieldWeek ?? -1) !== date.week;

const streakFor = async (
  store: Store,
  date: CaveDate,
  id: string | null
): Promise<{
  streak: number;
  best: number;
  /** True when this week's shield is still unused. */
  shieldReady: boolean;
  /** True when the shield will cover a day missed since the last descent. */
  shielding: boolean;
}> => {
  if (!id) return { streak: 0, best: 0, shieldReady: false, shielding: false };
  const raw = await store.hGetAll(keys.streak(id));
  const last = Number(raw.last ?? -10);
  const count = Number(raw.count ?? 0);
  const shielding = shieldCovers(raw, date);
  // A streak is alive if the last descent was today or yesterday, or the shield covers one missed day.
  const alive = date.dayNum - last <= 1 || shielding;
  return {
    streak: alive ? count : 0,
    best: Number(raw.best ?? 0),
    shieldReady: Number(raw.shieldWeek ?? -1) !== date.week,
    shielding,
  };
};

const markPlayed = async (
  store: Store,
  date: CaveDate,
  player: Player & { id: string },
  nowMs: number
): Promise<void> => {
  const raw = await store.hGetAll(keys.streak(player.id));
  const last = Number(raw.last ?? -10);
  const shielded = shieldCovers(raw, date);
  const count =
    last === date.dayNum - 1 || shielded ? Number(raw.count ?? 0) + 1 : 1;
  const best = Math.max(count, Number(raw.best ?? 0));
  // Always record today's explorer, so a wiped week still knows who is playing.
  await Promise.all([
    last === date.dayNum
      ? Promise.resolve()
      : store.hSet(keys.streak(player.id), {
          last: String(date.dayNum),
          count: String(count),
          best: String(best),
          ...(shielded ? { shieldWeek: String(date.week) } : {}),
        }),
    store.zAdd(keys.explorers(date.dayNum), {
      member: player.id,
      score: nowMs,
    }),
    store.hSet(keys.names(), { [player.id]: player.name }),
    store.hSet(keys.ids(), { [player.name]: player.id }),
  ]);
};

/** Thanks the explorers whose trails a walk used: score once per walker per owner per day. */
const creditTrails = async (
  store: Store,
  date: CaveDate,
  walker: Player & { id: string },
  owners: Set<string>
): Promise<void> => {
  if (owners.size === 0) return;
  const names = [...owners];
  const ids = await store.hMGet(keys.ids(), names);
  await Promise.all(
    ids.map(async (ownerId) => {
      if (!ownerId || ownerId === walker.id) return;
      const first = await store.hSetNX(
        keys.trailWalkers(date.dayNum, ownerId),
        walker.id,
        '1'
      );
      if (first === 1)
        await store.zIncrBy(keys.leaders(date.week), ownerId, TRAIL_SCORE);
    })
  );
};

/**
 * What happened to a returning explorer's work since they last played: trails
 * walked, lamps taken, signs kindled, the community goal and the streak shield.
 * Shown once a day, and only when there is something to tell.
 */
const awayReport = async (
  store: Store,
  date: CaveDate,
  id: string,
  community: Community,
  shielding: boolean
): Promise<AwayReport | null> => {
  const lampsKey = `lampsSeen:${date.week}`;
  const kindlesKey = `kindlesSeen:${date.week}`;
  const [life, streakRaw, carriers, kindles] = await Promise.all([
    store.hMGet(keys.life(id), ['tiles', 'awayDay', lampsKey, kindlesKey]),
    store.hGetAll(keys.streak(id)),
    lampCarriers(store, date.week, id),
    signKindlesFor(store, date.week, id),
  ]);
  if (Number(life[0] ?? 0) === 0 || Number(life[1] ?? -1) === date.dayNum)
    return null;
  // Trail credit is kept per day; count from the last day played up to today.
  const last = Number(streakRaw.last ?? date.dayNum);
  const from = Math.max(last, date.dayNum - 6);
  const walkerCounts = await Promise.all(
    Array.from({ length: date.dayNum - from + 1 }, (_, k) =>
      store.hLen(keys.trailWalkers(from + k, id))
    )
  );
  const trailWalkers = walkerCounts.reduce((sum, n) => sum + n, 0);
  const newLamps = Math.max(0, carriers.length - Number(life[2] ?? 0));
  const newKindles = Math.max(0, kindles - Number(life[3] ?? 0));
  await store.hSet(keys.life(id), {
    awayDay: String(date.dayNum),
    [lampsKey]: String(carriers.length),
    [kindlesKey]: String(kindles),
  });
  const report: AwayReport = {
    trailWalkers,
    lampTakers: newLamps > 0 ? carriers.slice(-newLamps) : [],
    kindles: newKindles,
    goalMet: community.goal.warmedToday,
    goalLight: community.goal.light,
    shielded: shielding,
    score:
      trailWalkers * TRAIL_SCORE +
      newLamps * LAMP_SCORE +
      newKindles * KINDLE_SCORE,
  };
  const anything =
    report.trailWalkers > 0 ||
    report.lampTakers.length > 0 ||
    report.kindles > 0 ||
    report.goalMet ||
    report.shielded;
  return anything ? report : null;
};

export const getSession = async (
  store: Store,
  player: Player,
  nowMs: number
): Promise<SessionResponse> => {
  const date = caveDate(nowMs);
  const cave = await caveOf(store, date.week);
  const s = await loadDay(store, cave, date, player.id);

  const [trodRaw, freshRaw, community, streak, life, inscription] =
    await Promise.all([
      store.hGetAll(keys.trod(date.week)),
      store.hGetAll(keys.fresh(date.week, date.dayNum)),
      communityFor(store, cave, date),
      streakFor(store, date, player.id),
      player.id
        ? store.hMGet(keys.life(player.id), ['tiles', 'freeTrail'])
        : [],
      inscriptionFor(store, date.dayNum),
    ]);
  const needsDark = player.id !== null && Number(life[0] ?? 0) === 0;
  const away = player.id
    ? await awayReport(store, date, player.id, community, streak.shielding)
    : null;
  const trod = Object.keys(trodRaw).map(Number);
  const seen = revealAround([...trod, s.pos]);
  const [items, signs, others, lamps] = await Promise.all([
    visibleItems(store, cave, date, seen, s),
    visibleSigns(store, date, seen, player.id),
    othersFor(store, date, seen, player.id),
    visibleLamps(store, date, seen, player.id),
  ]);

  return {
    type: 'session',
    username: player.name,
    loggedIn: player.id !== null,
    week: date.week,
    dayIdx: date.dayIdx,
    msToReset: date.msToReset,
    pos: s.pos,
    light: s.light,
    maxLight: s.maxLight,
    firstVisit: !s.started,
    away,
    shieldReady: streak.shieldReady,
    walkLessons: {
      dark: needsDark,
      // Older accounts with lit tiles predate the separate free-trail lesson.
      trail: life[1] === 'unseen' || (needsDark && life[1] !== 'walked'),
    },
    done: s.done,
    tiles: classify(cave, date, seen),
    trod,
    fresh: Object.keys(freshRaw).map(Number),
    flasks: items.flasks,
    relics: items.relics,
    hint: hintFor(cave, date, s),
    community,
    streak: streak.streak,
    signs,
    lamps,
    canLamp: !s.lamp,
    shades: cave.shades
      .filter((shade) => shade.region <= date.dayIdx)
      .map((shade) => ({ route: shade.route, offset: shade.offset })),
    serverNow: nowMs,
    others,
    deeds: deedViews(date, s),
    canSign: !s.sign,
    trailBy: trailOwner(trodRaw[String(s.pos)], player),
    theme: themeFor(date.dayNum),
    inscription,
  };
};

export const takeSteps = async (
  store: Store,
  player: Player & { id: string },
  path: number[],
  nowMs: number
): Promise<StepResponse> => {
  const date = caveDate(nowMs);
  const cave = await caveOf(store, date.week);
  const s = await loadDay(store, cave, date, player.id);
  const events: GameEvent[] = [];
  const trodNew: number[] = [];
  let confirmedSteps = 0;
  let stopped = false;
  let scoreGain = 0;
  let trailBy: string | null = null;
  const owners = new Set<string>();
  let hurt = false;

  const steps = path.slice(0, MAX_PATH);
  const [already, found, lampsRaw] = await Promise.all([
    steps.length > 0
      ? store.hMGet(keys.trod(date.week), steps.map(String))
      : Promise.resolve([]),
    store.hGetAll(keys.relics(date.week)),
    store.hGetAll(keys.lamps(date.week)),
  ]);

  for (let n = 0; n < steps.length; n++) {
    const next = steps[n] as number;
    const legal =
      Number.isInteger(next) &&
      next >= 0 &&
      next < cave.floor.length &&
      cave.floor[next] === 1 &&
      isOpen(next, date) &&
      isAdjacent(s.pos, next);
    if (!legal) {
      stopped = true;
      break;
    }

    // A shade that touches a walking explorer drains light and stops the walk.
    const arrive = nowMs + (n + 1) * STEP_MS;
    if (
      shadeRules.enabled &&
      arrive - s.hitAt >= SHADE_GRACE_MS &&
      cave.shades.some(
        (shade) =>
          shade.region === regionOf(next) &&
          shadeTouches(shade, s.pos, next, arrive, STEP_MS)
      )
    ) {
      const lost = Math.min(s.light, SHADE_DAMAGE);
      s.light -= lost;
      s.hitAt = arrive;
      hurt = true;
      stopped = true;
      events.push({ type: 'shade', idx: next, light: lost });
      break;
    }

    const walkedBefore = already[n] !== null || trodNew.includes(next);
    if (!walkedBefore) {
      const cost = cave.water.has(next) ? WATER_COST : 1;
      if (s.light < cost) {
        stopped = true;
        break;
      }
      // hSetNX decides who was first if two explorers step here at once.
      const first = await store.hSetNX(
        keys.trod(date.week),
        String(next),
        player.name
      );
      if (first === 1) {
        s.light -= cost;
        s.tiles += 1;
        scoreGain += 1;
        trodNew.push(next);
      }
    }
    confirmedSteps++;
    s.pos = next;
    let mark = trodNew.includes(next) ? 'd' : 'f';
    trailBy = walkedBefore ? trailOwner(already[n], player) : null;
    if (trailBy) owners.add(trailBy);

    const region = regionOf(next);
    if (
      (cave.flasks[region] as number[]).includes(next) &&
      !s.flasks.includes(next)
    ) {
      s.flasks.push(next);
      s.light += FLASK_LIGHT;
      mark = 'o';
      events.push({ type: 'flask', idx: next, light: FLASK_LIGHT });
    }
    const lampRaw = lampsRaw[String(next)];
    if (lampRaw) {
      const lamp = parseLamp(lampRaw);
      if (
        lamp.id !== player.id &&
        (await store.hSetNX(
          keys.lampsTaken(date.week),
          String(next),
          player.name
        )) === 1
      ) {
        s.light += lamp.light;
        mark = 'l';
        events.push({
          type: 'lamp',
          idx: next,
          light: lamp.light,
          by: lamp.by,
        });
        await store.zIncrBy(keys.leaders(date.week), lamp.id, LAMP_SCORE);
      }
    }
    if (cave.relics[region] === next) {
      const first = await store.hSetNX(
        keys.relics(date.week),
        String(region),
        player.name
      );
      if (region === date.dayIdx && !s.relic) {
        s.relic = true;
        mark = 'r';
        const watch = watchOf(nowMs);
        const firstInWatch = await store.hSetNX(
          keys.watches(date.week),
          `${region}:${watch}`,
          player.name
        );
        scoreGain += RELIC_SCORE + (firstInWatch === 1 ? FIRST_BONUS : 0);
        found[String(region)] ??= player.name;
        events.push({
          type: 'relic',
          region,
          first: first === 1,
          watch: firstInWatch === 1 ? watch : null,
        });
      } else if (first === 1) {
        scoreGain += RELIC_SCORE;
        events.push({ type: 'relic', region, first: true, watch: null });
      }
    }
    if (
      cave.echoes[region] === next &&
      region === date.dayIdx &&
      !s.echo &&
      found[String(region)] !== undefined
    ) {
      s.echo = true;
      mark = 'e';
      const first = await store.hSetNX(
        keys.echoes(date.week),
        String(region),
        player.name
      );
      scoreGain += ECHO_SCORE;
      events.push({ type: 'echo', region, first: first === 1 });
    }
    if (s.log.length < MAX_LOG) s.log += mark;
  }

  if (confirmedSteps > 0 || hurt) {
    scoreGain += settleDeeds(date, s, events);

    const writes: Promise<unknown>[] = [
      saveDay(store, date, player.id, s),
      markPlayed(store, date, player, nowMs),
      creditTrails(store, date, player, owners),
    ];
    const lifeKey = keys.life(player.id);
    const walkedFree = confirmedSteps > trodNew.length;
    if (walkedFree) writes.push(store.hSet(lifeKey, { freeTrail: 'walked' }));
    if (trodNew.length > 0) {
      writes.push(
        store.hIncrBy(lifeKey, 'tiles', trodNew.length).then(async (total) => {
          if (total === trodNew.length && !walkedFree) {
            // First dark walk. Preserve a free lesson already learned on another walk.
            await store.hSetNX(lifeKey, 'freeTrail', 'unseen');
          }
        })
      );
    }
    if (scoreGain > 0)
      writes.push(store.zIncrBy(keys.leaders(date.week), player.id, scoreGain));
    if (trodNew.length > 0) {
      writes.push(
        store.hSet(
          keys.fresh(date.week, date.dayNum),
          Object.fromEntries(trodNew.map((i) => [String(i), '1']))
        )
      );
    }
    await Promise.all(writes);
  }

  const seen = revealAround([...trodNew, s.pos]);
  const [items, signs, lamps] = await Promise.all([
    visibleItems(store, cave, date, seen, s),
    visibleSigns(store, date, seen, player.id),
    visibleLamps(store, date, seen, player.id),
  ]);
  return {
    type: 'step',
    pos: s.pos,
    light: s.light,
    tiles: classify(cave, date, seen),
    trodNew,
    flasks: items.flasks,
    relics: items.relics,
    events,
    hint: hintFor(cave, date, s),
    stopped,
    signs,
    lamps,
    deeds: deedViews(date, s),
    trailBy,
  };
};

/**
 * Testing aid: fills the lantern back up and reopens the day, keeping position,
 * deeds and score. Callers must check the player is a moderator first.
 */
export const refillLight = async (
  store: Store,
  player: Player & { id: string },
  nowMs: number
): Promise<RefillResponse> => {
  const date = caveDate(nowMs);
  const cave = await caveOf(store, date.week);
  const s = await loadDay(store, cave, date, player.id);
  s.light = Math.max(s.light, s.maxLight);
  s.done = false;
  await saveDay(store, date, player.id, s);
  return { type: 'refill', light: s.light, maxLight: s.maxLight };
};

/** Plants today's sign on the tile the player stands on. One a day, one per tile. */
export const placeSign = async (
  store: Store,
  player: Player & { id: string },
  phrase: number,
  nowMs: number
): Promise<SignResponse> => {
  if (
    !Number.isInteger(phrase) ||
    phrase < 0 ||
    phrase >= SIGN_PHRASES.length
  ) {
    throw new GameError('That sign is not in the book.');
  }
  const date = caveDate(nowMs);
  const cave = await caveOf(store, date.week);
  const s = await loadDay(store, cave, date, player.id);
  if (s.sign) throw new GameError('You have already left a sign today.');
  const placed = await store.hSetNX(
    keys.signs(date.week),
    String(s.pos),
    `${phrase}|${player.id}|${player.name}`
  );
  if (placed !== 1)
    throw new GameError('There is already a sign here. Try another tile.');

  s.sign = true;
  const events: GameEvent[] = [];
  const scoreGain = settleDeeds(date, s, events);
  const writes: Promise<unknown>[] = [
    saveDay(store, date, player.id, s),
    markPlayed(store, date, player, nowMs),
  ];
  if (scoreGain > 0)
    writes.push(store.zIncrBy(keys.leaders(date.week), player.id, scoreGain));
  await Promise.all(writes);
  return {
    type: 'sign',
    sign: {
      idx: s.pos,
      phrase,
      by: player.name,
      kindles: 0,
      mine: true,
      kindled: false,
    },
    deeds: deedViews(date, s),
    events,
  };
};

/** Leaves the explorer's remaining light, up to LAMP_MAX, in a lamp on their tile. Once a day. */
export const leaveLamp = async (
  store: Store,
  player: Player & { id: string },
  nowMs: number
): Promise<LampResponse> => {
  const date = caveDate(nowMs);
  const cave = await caveOf(store, date.week);
  const s = await loadDay(store, cave, date, player.id);
  if (!s.started) throw new GameError('Light a tile first.');
  if (s.lamp) throw new GameError('You have already left a lamp today.');
  if (s.light < 1) throw new GameError('Your lantern is dry.');
  const light = Math.min(s.light, LAMP_MAX);
  const placed = await store.hSetNX(
    keys.lamps(date.week),
    String(s.pos),
    `${light}|${player.id}|${player.name}`
  );
  if (placed !== 1)
    throw new GameError('A lamp already burns here. Try another tile.');
  s.light -= light;
  s.lamp = true;
  await saveDay(store, date, player.id, s);
  return {
    type: 'lamp',
    lamp: { idx: s.pos, light, by: player.name, mine: true },
    light: s.light,
  };
};

/** Names of the explorers who picked up this player's lamps this week. */
const lampCarriers = async (
  store: Store,
  week: number,
  id: string
): Promise<string[]> => {
  const [all, taken] = await Promise.all([
    store.hGetAll(keys.lamps(week)),
    store.hGetAll(keys.lampsTaken(week)),
  ]);
  return Object.entries(all)
    .filter(([tile, raw]) => parseLamp(raw).id === id && taken[tile])
    .map(([tile]) => taken[tile] as string);
};

/** Thanks a sign's author. Works once per sign, from the sign's tile or the one next to it. */
export const kindleSign = async (
  store: Store,
  player: Player & { id: string },
  idx: number,
  nowMs: number
): Promise<KindleResponse> => {
  const date = caveDate(nowMs);
  const cave = await caveOf(store, date.week);
  const raw = Number.isInteger(idx)
    ? await store.hGet(keys.signs(date.week), String(idx))
    : undefined;
  if (raw === undefined) throw new GameError('There is no sign there.');
  const sign = parseSign(raw);
  if (sign.id === player.id) throw new GameError('That is your own sign.');
  const s = await loadDay(store, cave, date, player.id);
  if (s.pos !== idx && !isAdjacent(s.pos, idx))
    throw new GameError('Walk up to the sign first.');
  const first = await store.hSetNX(
    keys.kindled(date.week),
    `${idx}:${player.id}`,
    '1'
  );
  if (first !== 1) throw new GameError('You have already kindled this sign.');

  s.light += KINDLE_LIGHT;
  const [kindles] = await Promise.all([
    store.hIncrBy(keys.kindles(date.week), String(idx), 1),
    store.zIncrBy(keys.leaders(date.week), sign.id, KINDLE_SCORE),
    saveDay(store, date, player.id, s),
    markPlayed(store, date, player, nowMs),
  ]);
  return { type: 'kindle', idx, kindles, light: s.light };
};

export const getResult = async (
  store: Store,
  player: Player & { id: string },
  nowMs: number
): Promise<ResultResponse> => {
  const date = caveDate(nowMs);
  const cave = await caveOf(store, date.week);
  const s = await loadDay(store, cave, date, player.id);
  if (s.started && !s.done) {
    s.done = true;
    await saveDay(store, date, player.id, s);
  }

  const leadersKey = keys.leaders(date.week);
  const [
    score,
    rankAsc,
    explorers,
    top,
    names,
    community,
    streak,
    relicFoundBy,
    lifeTiles,
    trailWalkers,
    carriers,
    joined,
  ] = await Promise.all([
    store.zScore(leadersKey, player.id),
    store.zRank(leadersKey, player.id),
    store.zCard(leadersKey),
    store.zRange(leadersKey, 0, 4, { reverse: true, by: 'rank' }),
    store.hGetAll(keys.names()),
    communityFor(store, cave, date),
    streakFor(store, date, player.id),
    store.hGet(keys.relics(date.week), String(date.dayIdx)),
    store.hGet(keys.life(player.id), 'tiles'),
    store.hLen(keys.trailWalkers(date.dayNum, player.id)),
    lampCarriers(store, date.week, player.id),
    store.hGet(keys.life(player.id), 'joined'),
  ]);
  const leaderNames = top.map((m) => names[m.member] ?? 'someone');
  const leaderAvatars = await avatarsOf(store, leaderNames);
  const leaders: LeaderRow[] = top.map((m, n) => ({
    name: leaderNames[n] as string,
    score: m.score,
    avatar: leaderAvatars[n] ?? null,
  }));

  const result: Omit<ResultResponse, 'shareText'> = {
    type: 'result',
    tilesToday: s.tiles,
    maxLight: s.maxLight,
    score: score ?? 0,
    rank: rankAsc === undefined ? 0 : explorers - rankAsc,
    explorers,
    streak: streak.streak,
    bestStreak: streak.best,
    shieldReady: streak.shieldReady,
    relicToday: s.relic,
    relicFoundBy: relicFoundBy ?? null,
    trailWalkers,
    lampCarriers: carriers,
    canLamp: s.started && !s.lamp && s.light > 0,
    light: s.light,
    community,
    leaders,
    todayRegion: regionInfo(themeFor(date.dayNum), date.dayIdx).name,
    // Tomorrow may wear a different theme, so name it the way it will look.
    tomorrowRegion:
      date.dayIdx + 1 < REGION_COUNT
        ? regionInfo(themeFor(date.dayNum + 1), date.dayIdx + 1).name
        : null,
    resetsAt: nowMs + date.msToReset,
    msToReset: date.msToReset,
    deeds: deedViews(date, s),
    title: rankFor(Number(lifeTiles ?? 0)),
    started: s.started,
    shared: s.shared,
    joined: joined === '1',
    subreddit: null,
    route: routeCard(s.log),
  };
  return { ...result, shareText: shareText(result, date.dayIdx) };
};

const DEED_EMOJI: Record<DeedId, string> = {
  relic: '💎',
  tiles: '👣',
  flask: '🛢️',
  depth: '⬇️',
  sign: '🪧',
};
const BAR_CELLS = 10;

/**
 * The comment a player posts to show their day: a small emoji card, like a
 * daily-puzzle grid. It says how the day went, never where anything is.
 */
export const shareText = (
  r: Omit<ResultResponse, 'shareText'>,
  dayIdx: number
): string => {
  const share = r.maxLight > 0 ? Math.min(1, r.tilesToday / r.maxLight) : 0;
  const lit = r.tilesToday > 0 ? Math.max(1, Math.round(share * BAR_CELLS)) : 0;
  const bar = '🟨'.repeat(lit) + '⬛'.repeat(BAR_CELLS - lit);
  const done = r.deeds.filter((d) => d.done).length;
  const deeds = r.deeds.map((d) => (d.done ? DEED_EMOJI[d.id] : '⬜')).join('');
  const pct =
    r.community.total > 0
      ? Math.round((r.community.mapped / r.community.total) * 100)
      : 0;
  const last = [r.title.title, `🗺️ ${pct}% mapped together`];
  if (r.lampCarriers.length > 0)
    last.unshift(`🕯️ u/${r.lampCarriers[0]} took up my lamp`);
  if (r.trailWalkers > 0)
    last.unshift(
      `🤝 ${r.trailWalkers} ${
        r.trailWalkers === 1 ? 'explorer' : 'explorers'
      } walked my trails`
    );
  if (r.streak > 1) last.unshift(`🔥 ${r.streak}-day streak`);
  return [
    `🏮 **Lantern · Day ${dayIdx + 1} · ${r.todayRegion}**`,
    `${bar} ${r.tilesToday} ${r.tilesToday === 1 ? 'tile' : 'tiles'} lit`,
    ...(r.route ? [`🧭 ${r.route}`] : []),
    `${deeds} ${done}/${r.deeds.length} deeds${
      r.relicToday ? ' · relic found' : ''
    }`,
    last.join(' · '),
  ].join('  \n');
};

/** Claims today's one share and returns the comment to post. */
export const claimShare = async (
  store: Store,
  player: Player & { id: string },
  nowMs: number
): Promise<string> => {
  const date = caveDate(nowMs);
  const cave = await caveOf(store, date.week);
  const s = await loadDay(store, cave, date, player.id);
  if (!s.started) throw new GameError('Light a tile first.');
  if (s.shared) throw new GameError("You have already posted today's result.");
  s.shared = true;
  await saveDay(store, date, player.id, s);
  return (await getResult(store, player, nowMs)).shareText;
};

/** Gives the share back when the comment could not be posted. */
export const releaseShare = async (
  store: Store,
  player: Player & { id: string },
  nowMs: number
): Promise<void> => {
  const date = caveDate(nowMs);
  await store.hSet(keys.player(date.dayNum, player.id), { shared: '0' });
};

/** Remembers that the player joined the subreddit from the game, so the button goes away. */
export const markJoined = async (store: Store, id: string): Promise<void> => {
  await store.hSet(keys.life(id), { joined: '1' });
};

/** True the first time a player holds a rank, so their flair is only written when it changes. */
export const claimFlair = async (
  store: Store,
  id: string,
  title: string
): Promise<boolean> => {
  const current = await store.hGet(keys.life(id), 'flair');
  if (current === title) return false;
  await store.hSet(keys.life(id), { flair: title });
  return true;
};

/** Count thanks across this expedition's signs without exposing their locations. */
const signKindlesFor = async (
  store: Store,
  week: number,
  authorId: string | null
): Promise<number> => {
  if (!authorId) return 0;
  const signs = await store.hGetAll(keys.signs(week));
  const fields = Object.entries(signs)
    .filter(([, raw]) => parseSign(raw).id === authorId)
    .map(([tile]) => tile);
  if (fields.length === 0) return 0;
  const counts = await store.hMGet(keys.kindles(week), fields);
  return counts.reduce<number>((sum, count) => sum + Number(count ?? 0), 0);
};

export const getSummary = async (
  store: Store,
  player: Player,
  nowMs: number
): Promise<SummaryResponse> => {
  const date = caveDate(nowMs);
  const cave = await caveOf(store, date.week);
  const theme = themeFor(date.dayNum);
  const region = regionInfo(theme, date.dayIdx);
  const [
    community,
    streak,
    s,
    relicFoundBy,
    lifeTiles,
    signKindles,
    inscription,
    trodRaw,
  ] = await Promise.all([
    communityFor(store, cave, date),
    streakFor(store, date, player.id),
    loadDay(store, cave, date, player.id),
    store.hGet(keys.relics(date.week), String(date.dayIdx)),
    player.id
      ? store.hGet(keys.life(player.id), 'tiles')
      : Promise.resolve(undefined),
    signKindlesFor(store, date.week, player.id),
    inscriptionFor(store, date.dayNum),
    store.hGetAll(keys.trod(date.week)),
  ]);
  const top = date.dayIdx * REGION_H;
  const trail: [number, number][] = Object.keys(trodRaw)
    .map(Number)
    .filter((i) => regionOf(i) === date.dayIdx)
    .map((i) => [idxX(i), idxY(i) - top]);
  return {
    type: 'summary',
    todayUrl: null,
    week: date.week,
    dayIdx: date.dayIdx,
    regionName: region.name,
    regionBlurb: region.blurb,
    community,
    light: player.id ? s.light : null,
    streak: streak.streak,
    msToReset: date.msToReset,
    rankTitle: player.id ? rankFor(Number(lifeTiles ?? 0)).title : null,
    relicFoundBy: relicFoundBy ?? null,
    deedsDone: s.deeds.length,
    signKindles,
    theme,
    inscription,
    newcomer: !player.id || (Number(lifeTiles ?? 0) === 0 && !s.started),
    trail,
  };
};

/** Title for the day's post, e.g. "Lantern · Day 3: The Flooded Gallery". */
export const postTitle = (nowMs: number): string => {
  const date = caveDate(nowMs);
  const region = regionInfo(themeFor(date.dayNum), date.dayIdx);
  return `Lantern · Day ${date.dayIdx + 1}: ${region.name}`;
};

/** dayNum of a given region's day within an expedition. Expeditions start on day 4 of the epoch, a Monday. */
const dayOf = (week: number, region: number): number => week * 7 + 4 + region;

/**
 * Everything the recap post shows about one expedition. While the week is
 * running it only shows what explorers have already walked.
 */
export const getRecap = async (
  store: Store,
  week: number,
  nowMs: number
): Promise<RecapResponse> => {
  const date = caveDate(nowMs);
  if (week > date.week) throw new GameError('That cave has not opened yet.');
  const final = week < date.week;
  const open = final ? REGION_COUNT : date.dayIdx + 1;
  const cave = await caveOf(store, week);

  const [trodRaw, found, top, names, signsRaw, kindlesRaw] = await Promise.all([
    store.hGetAll(keys.trod(week)),
    store.hGetAll(keys.relics(week)),
    store.zRange(keys.leaders(week), 0, 4, { reverse: true, by: 'rank' }),
    store.hGetAll(keys.names()),
    store.hGetAll(keys.signs(week)),
    store.hGetAll(keys.kindles(week)),
  ]);
  const explorers = await store.zCard(keys.leaders(week));

  const trod = Object.keys(trodRaw)
    .map(Number)
    .filter((i) => regionOf(i) < open)
    .sort((a, b) => a - b);
  const walked = new Set(trod);
  const unwalked: number[] = [];
  if (final)
    for (let i = 0; i < cave.floor.length; i++)
      if (cave.floor[i] === 1 && !walked.has(i)) unwalked.push(i);

  const perRegion = new Array<number>(REGION_COUNT).fill(0);
  const perName = new Map<string, number>();
  for (const i of trod) {
    perRegion[regionOf(i)] = (perRegion[regionOf(i)] ?? 0) + 1;
    const by = trodRaw[String(i)] as string;
    perName.set(by, (perName.get(by) ?? 0) + 1);
  }
  const cartographerRows = [...perName]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 3);

  const leaderNames = top.map((m) => names[m.member] ?? 'someone');
  const finders = Array.from(
    { length: open },
    (_, r) => found[String(r)] ?? null
  );
  const avatarNames = [
    ...new Set([
      ...leaderNames,
      ...cartographerRows.map(([n]) => n),
      ...finders.filter((f) => f !== null),
    ]),
  ];
  const avatarList = await avatarsOf(store, avatarNames);
  const avatar = (name: string | null): string | null =>
    name === null ? null : avatarList[avatarNames.indexOf(name)] ?? null;

  const regions: RecapRegion[] = finders.map((relicBy, r) => {
    const info = regionInfo(themeFor(dayOf(week, r)), r);
    return {
      name: info.name,
      accent: info.accent,
      relicBy,
      relicByAvatar: avatar(relicBy),
      mapped: perRegion[r] ?? 0,
      total: cave.floorCounts[r] as number,
    };
  });

  let topSign: RecapResponse['topSign'] = null;
  for (const [idx, count] of Object.entries(kindlesRaw)) {
    const raw = signsRaw[idx];
    if (!raw || Number(count) <= (topSign?.kindles ?? 0)) continue;
    const sign = parseSign(raw);
    topSign = {
      phrase: SIGN_PHRASES[sign.phrase] ?? '',
      by: sign.by,
      kindles: Number(count),
    };
  }

  const total = regions.reduce((sum, r) => sum + r.total, 0);
  return {
    type: 'recap',
    week,
    final,
    open,
    trod,
    unwalked,
    // Only relics somebody reached on a day that has ended; the rest stay secret until the week ends.
    relics: cave.relics
      .slice(0, open)
      .filter((_, r) => final || (finders[r] !== null && r < date.dayIdx)),
    regions,
    explorers,
    mapped: trod.length,
    total,
    leaders: top.map((m, n) => ({
      name: leaderNames[n] as string,
      score: m.score,
      avatar: avatar(leaderNames[n] as string),
    })),
    cartographers: cartographerRows.map(
      ([name, tiles]): RecapExplorer => ({ name, tiles, avatar: avatar(name) })
    ),
    topSign,
    todayUrl: null,
  };
};

/** Title for an expedition's recap post. */
export const recapTitle = (week: number, nowMs: number): string => {
  const date = caveDate(nowMs);
  return week < date.week
    ? "Lantern · The week's map: everything we lit together"
    : `Lantern · The map so far (day ${date.dayIdx + 1} of ${REGION_COUNT})`;
};
