import { WATER_COST } from './cave.ts';

export const FLASK_LIGHT = 5;
export const MAX_PATH = 400;
/** How long the explorer takes to cross one tile. Shades are checked on this clock. */
export const STEP_MS = 105;

/**
 * Where the explorer is drawn partway through a walk: between which two tiles,
 * and how far along. `steps` is the time since the walk started, in steps. A
 * frame can be stamped slightly before the walk began, so it is clamped at 0.
 */
export const walkPose = (
  path: readonly number[],
  from: number,
  steps: number
): { a: number; b: number; frac: number } | null => {
  if (path.length === 0 || !Number.isFinite(steps)) return null;
  const t = Math.max(0, steps);
  const n = Math.min(path.length - 1, Math.floor(t));
  return {
    a: n === 0 ? from : (path[n - 1] as number),
    b: path[n] as number,
    frac: Math.min(1, t - n),
  };
};

/** Predicts the affordable prefix of a route using the explorer's visible map. */
export const previewWalk = (
  path: readonly number[],
  light: number,
  trod: ReadonlySet<number>,
  flasks: ReadonlySet<number>,
  water: ReadonlySet<number> = new Set(),
  /** Light waiting in other explorers' lamps, by tile. */
  lamps: ReadonlyMap<number, number> = new Map()
): { path: number[]; cost: number; gained: number } => {
  let cost = 0;
  let gained = 0;
  const reached = [];
  const visited = new Set<number>();
  for (const tile of path) {
    if (reached.length >= MAX_PATH) break;
    if (!visited.has(tile)) {
      if (!trod.has(tile)) {
        const step = water.has(tile) ? WATER_COST : 1;
        if (light + gained - cost < step) break;
        cost += step;
      }
      if (flasks.has(tile)) gained += FLASK_LIGHT;
      gained += lamps.get(tile) ?? 0;
      visited.add(tile);
    }
    reached.push(tile);
  }
  return { path: reached, cost, gained };
};
