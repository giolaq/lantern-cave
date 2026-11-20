export const FLASK_LIGHT = 5;
export const MAX_PATH = 400;

/** Predicts the affordable prefix of a route using the explorer's visible map. */
export const previewWalk = (
  path: readonly number[],
  light: number,
  trod: ReadonlySet<number>,
  flasks: ReadonlySet<number>
): { path: number[]; cost: number; gained: number } => {
  let cost = 0;
  let gained = 0;
  const reached = [];
  const visited = new Set<number>();
  for (const tile of path) {
    if (reached.length >= MAX_PATH) break;
    if (!visited.has(tile)) {
      if (!trod.has(tile)) {
        if (light + gained - cost <= 0) break;
        cost++;
      }
      if (flasks.has(tile)) gained += FLASK_LIGHT;
      visited.add(tile);
    }
    reached.push(tile);
  }
  return { path: reached, cost, gained };
};
