// Deterministic cave generation. The same seed always yields the same cave,
// so the server never has to store the map: it regenerates it on demand.
// The client never imports generateCave; it only sees tiles the server reveals.

export const CAVE_W = 24;
export const REGION_H = 20;
export const REGION_COUNT = 7;
export const CAVE_H = REGION_H * REGION_COUNT;
export const FLASKS_PER_REGION = 3;

export type RegionInfo = {
  name: string;
  blurb: string;
  accent: string;
};

export const REGIONS: readonly RegionInfo[] = [
  { name: 'The Mouth', blurb: 'Daylight ends here.', accent: '#e8a23a' },
  {
    name: 'Whispering Stairs',
    blurb: 'Every step answers back.',
    accent: '#7fb7a3',
  },
  {
    name: 'The Flooded Gallery',
    blurb: 'Still water, old echoes.',
    accent: '#5aa0d8',
  },
  {
    name: 'Crystal Vein',
    blurb: 'The walls keep a little of your light.',
    accent: '#b58be0',
  },
  {
    name: 'The Collapse',
    blurb: 'Something fell here, long ago.',
    accent: '#c9805a',
  },
  {
    name: 'Painted Hall',
    blurb: 'Someone was here before us.',
    accent: '#d8c15a',
  },
  { name: 'The Heart', blurb: 'As deep as it goes.', accent: '#e0607a' },
];

export type Cave = {
  seed: string;
  /** 1 = floor, 0 = rock. Length CAVE_W * CAVE_H. */
  floor: Uint8Array;
  /** Entry tile of each region (where the day's descent starts). */
  entries: number[];
  /** Relic tile of each region. */
  relics: number[];
  /** Oil flask tiles of each region. */
  flasks: number[][];
  /** Number of floor tiles in each region. */
  floorCounts: number[];
};

export const toIdx = (x: number, y: number): number => y * CAVE_W + x;
export const idxX = (idx: number): number => idx % CAVE_W;
export const idxY = (idx: number): number => Math.floor(idx / CAVE_W);
export const regionOf = (idx: number): number =>
  Math.floor(idxY(idx) / REGION_H);

export const isAdjacent = (a: number, b: number): boolean => {
  const dx = Math.abs(idxX(a) - idxX(b));
  const dy = Math.abs(idxY(a) - idxY(b));
  return dx + dy === 1;
};

/** Tiles a lantern reveals when standing on idx (a rough circle, radius ~2). */
export const ringAround = (idx: number): number[] => {
  const cx = idxX(idx);
  const cy = idxY(idx);
  const out: number[] = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy > 5) continue;
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= CAVE_W || y >= CAVE_H) continue;
      out.push(toIdx(x, y));
    }
  }
  return out;
};

const hashSeed = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Breadth-first distances from start, restricted to one region's floor. */
const regionDistances = (
  floor: Uint8Array,
  start: number,
  region: number
): Map<number, number> => {
  const dist = new Map<number, number>([[start, 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head] as number;
    const d = dist.get(cur) as number;
    for (const [dx, dy] of DIRS) {
      const x = idxX(cur) + dx;
      const y = idxY(cur) + dy;
      if (x < 0 || y < 0 || x >= CAVE_W || y >= CAVE_H) continue;
      const n = toIdx(x, y);
      if (floor[n] !== 1 || dist.has(n) || regionOf(n) !== region) continue;
      dist.set(n, d + 1);
      queue.push(n);
    }
  }
  return dist;
};

export const generateCave = (seed: string): Cave => {
  const rand = mulberry32(hashSeed(seed));
  const floor = new Uint8Array(CAVE_W * CAVE_H);
  const entries: number[] = [];
  const relics: number[] = [];
  const flasks: number[][] = [];
  const floorCounts: number[] = [];

  let entryX = 6 + Math.floor(rand() * (CAVE_W - 12));

  for (let r = 0; r < REGION_COUNT; r++) {
    const top = r * REGION_H + (r === 0 ? 1 : 0);
    const bottom = r * REGION_H + REGION_H - 1;
    const entry = toIdx(entryX, top);
    entries.push(entry);

    const carved: number[] = [];
    const carve = (x: number, y: number): void => {
      if (x < 1 || x > CAVE_W - 2 || y < top || y > bottom) return;
      const i = toIdx(x, y);
      if (floor[i] === 1) return;
      floor[i] = 1;
      carved.push(i);
    };

    carve(entryX, top);
    const target = Math.floor(CAVE_W * REGION_H * (0.36 + rand() * 0.08));
    let x = entryX;
    let y = top;
    let dir = 2;
    let guard = 0;
    while (carved.length < target && guard++ < 40000) {
      // Mostly keep going the same way, which makes corridors rather than blobs.
      if (rand() > 0.55) dir = Math.floor(rand() * 4);
      const [dx, dy] = DIRS[dir] as readonly [number, number];
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 1 || nx > CAVE_W - 2 || ny < top || ny > bottom) {
        dir = Math.floor(rand() * 4);
        continue;
      }
      x = nx;
      y = ny;
      carve(x, y);
      // Now and then open a small chamber.
      if (rand() < 0.05) {
        for (let cy = -1; cy <= 1; cy++)
          for (let cx = -1; cx <= 1; cx++) carve(x + cx, y + cy);
      }
      // Now and then jump back to an old tile so the cave branches.
      if (rand() < 0.03) {
        const from = carved[Math.floor(rand() * carved.length)] as number;
        x = idxX(from);
        y = idxY(from);
      }
    }

    // Exit: drop a shaft from the lowest carved tile to the region's bottom row.
    if (r < REGION_COUNT - 1) {
      let lowest = entry;
      for (const i of carved) if (idxY(i) > idxY(lowest)) lowest = i;
      for (let sy = idxY(lowest); sy <= bottom; sy++) carve(idxX(lowest), sy);
      entryX = idxX(lowest);
    }

    const dist = regionDistances(floor, entry, r);
    let relic = entry;
    let far = -1;
    for (const [i, d] of dist) {
      // Never put the relic in the exit shaft's last tile, so it stays a detour.
      if (d > far && idxY(i) < bottom) {
        far = d;
        relic = i;
      }
    }
    relics.push(relic);

    const candidates = [...dist.entries()]
      .filter(([i, d]) => d >= 6 && i !== relic)
      .map(([i]) => i)
      .sort((a, b) => a - b);
    const picked: number[] = [];
    while (picked.length < FLASKS_PER_REGION && candidates.length > 0) {
      const at = Math.floor(rand() * candidates.length);
      picked.push(candidates.splice(at, 1)[0] as number);
    }
    flasks.push(picked);
    floorCounts.push(carved.length);
  }

  return { seed, floor, entries, relics, flasks, floorCounts };
};

// ---- Calendar -------------------------------------------------------------

const DAY_MS = 86_400_000;
/** Day 4 of the Unix epoch (5 Jan 1970) was a Monday; expeditions start on Mondays, UTC. */
const MONDAY_OFFSET = 4;

export type CaveDate = {
  /** Days since the Unix epoch, UTC. */
  dayNum: number;
  /** Expedition number: one per week. */
  week: number;
  /** 0 = Monday ... 6 = Sunday. Also the index of the newest open region. */
  dayIdx: number;
  /** Milliseconds until the next UTC midnight. */
  msToReset: number;
};

export const caveDate = (nowMs: number): CaveDate => {
  const dayNum = Math.floor(nowMs / DAY_MS);
  const since = dayNum - MONDAY_OFFSET;
  return {
    dayNum,
    week: Math.floor(since / 7),
    dayIdx: ((since % 7) + 7) % 7,
    msToReset: (dayNum + 1) * DAY_MS - nowMs,
  };
};
