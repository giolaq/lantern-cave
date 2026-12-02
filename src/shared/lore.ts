// Ranks, daily deeds and sign phrases. Shared so the client can label what the server decides.

export type Rank = {
  title: string;
  /** Lifetime tiles lit needed to hold this rank. */
  at: number;
};

export const RANKS: readonly Rank[] = [
  { title: 'Wanderer', at: 0 },
  { title: 'Torchbearer', at: 40 },
  { title: 'Pathfinder', at: 120 },
  { title: 'Cartographer', at: 300 },
  { title: 'Deepwalker', at: 700 },
  { title: 'Lamplighter', at: 1500 },
];

export type RankView = {
  title: string;
  /** Lifetime tiles lit. */
  tiles: number;
  /** Tiles at which this rank started. */
  from: number;
  nextTitle: string | null;
  nextAt: number | null;
};

export const rankFor = (tiles: number): RankView => {
  let at = 0;
  for (let n = 0; n < RANKS.length; n++)
    if (tiles >= (RANKS[n] as Rank).at) at = n;
  const rank = RANKS[at] as Rank;
  const next = RANKS[at + 1];
  return {
    title: rank.title,
    tiles,
    from: rank.at,
    nextTitle: next?.title ?? null,
    nextAt: next?.at ?? null,
  };
};

/** Signs are picked from this list, so nothing typed by a player ever reaches the map. */
export const SIGN_PHRASES: readonly string[] = [
  'Relic this way',
  'Dead end',
  'Oil flask nearby',
  'Good trail ahead',
  'Mind the dark',
  'The way down',
  'Turn back',
  'I was here first',
];

export type DeedId = 'relic' | 'tiles' | 'flask' | 'depth' | 'sign';

export const DEED_TILES = 20;

export const DEED_LABELS: Record<DeedId, string> = {
  relic: "Find today's relic",
  tiles: `Light ${DEED_TILES} new tiles`,
  flask: 'Pick up an oil flask',
  depth: "Reach the bottom of today's region",
  sign: 'Leave a sign for others',
};

const ROTATING: readonly DeedId[] = ['tiles', 'flask', 'depth', 'sign'];

/** Three deeds a day: the relic, plus two that rotate. The last region has no way further down. */
export const deedsFor = (dayNum: number, lastRegion: boolean): DeedId[] => {
  const pool = lastRegion ? ROTATING.filter((d) => d !== 'depth') : ROTATING;
  const a = ((dayNum % pool.length) + pool.length) % pool.length;
  const b =
    (a + 1 + (Math.floor(dayNum / pool.length) % (pool.length - 1))) %
    pool.length;
  return ['relic', pool[a] as DeedId, pool[b] as DeedId];
};

export type DeedView = {
  id: DeedId;
  label: string;
  done: boolean;
};
