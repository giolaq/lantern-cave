import { WATER_COST } from './cave.ts';

export const FLASK_LIGHT = 5;

/**
 * The tiles the explorer actually moves through. Rubble at the end of a walk is
 * pushed, not walked onto, so pushing it from next door moves nowhere.
 */
export const walkedTiles = (
  path: readonly number[],
  rubble: { has: (idx: number) => boolean }
): number[] =>
  path.length > 0 && rubble.has(path[path.length - 1] as number)
    ? path.slice(0, -1)
    : [...path];
export const MAX_PATH = 400;

/** Predicts the affordable prefix of a route using the explorer's visible map. */
export const previewWalk = (
  path: readonly number[],
  light: number,
  trod: ReadonlySet<number>,
  flasks: ReadonlySet<number>,
  water: ReadonlySet<number> = new Set()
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
      visited.add(tile);
    }
    reached.push(tile);
  }
  return { path: reached, cost, gained };
};
