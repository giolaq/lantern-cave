import { CAVE_H, CAVE_W, idxX, idxY, toIdx } from './cave.ts';

export type Goal = 'relic' | 'lamp' | 'flask' | 'depth';

export type Advice = { goal: Goal; cost: number };

/** Most rewarding first: the relic deed, then light back, then the depth deed. */
const ORDER: readonly Goal[] = ['relic', 'lamp', 'flask', 'depth'];

/**
 * When light runs low, finds the most rewarding goal the explorer can still
 * reach on the tiles they can see. Dark tiles cost 1 light, lit trails are free.
 */
export const lowLightAdvice = (o: {
  pos: number;
  light: number;
  isFloor: (idx: number) => boolean;
  trod: ReadonlySet<number>;
  flasks: ReadonlySet<number>;
  /** Lamps other explorers left, which hold light to pick up. */
  lamps?: ReadonlySet<number>;
  /** Today's relic, when the explorer can see it and has not reached it. */
  relic: number | null;
  /** Row of the depth deed, when that deed is still open today. */
  depthRow: number | null;
}): Advice | null => {
  const goalAt = (idx: number): Goal | null => {
    if (idx === o.relic) return 'relic';
    if (o.lamps?.has(idx)) return 'lamp';
    if (o.flasks.has(idx)) return 'flask';
    if (o.depthRow !== null && idxY(idx) === o.depthRow) return 'depth';
    return null;
  };

  // 0-1 breadth-first search: free trail steps go to the front of the queue.
  const cost = new Map<number, number>([[o.pos, 0]]);
  const deque: number[] = [o.pos];
  const best = new Map<Goal, number>();
  while (deque.length > 0) {
    const cur = deque.shift() as number;
    const c = cost.get(cur) as number;
    const goal = cur === o.pos ? null : goalAt(cur);
    if (goal && !best.has(goal)) best.set(goal, c);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const x = idxX(cur) + dx;
      const y = idxY(cur) + dy;
      if (x < 0 || y < 0 || x >= CAVE_W || y >= CAVE_H) continue;
      const n = toIdx(x, y);
      if (!o.isFloor(n)) continue;
      const step = o.trod.has(n) ? 0 : 1;
      const next = c + step;
      if (next > o.light || next >= (cost.get(n) ?? Infinity)) continue;
      cost.set(n, next);
      if (step === 0) deque.unshift(n);
      else deque.push(n);
    }
  }
  for (const goal of ORDER) {
    const c = best.get(goal);
    if (c !== undefined) return { goal, cost: c };
  }
  return null;
};

const GOAL_TEXT: Record<Goal, string> = {
  relic: "today's relic",
  lamp: 'a lamp someone left',
  flask: 'an oil flask',
  depth: 'the deepest row',
};

/** What the explorer is told when their light runs low. */
export const adviceText = (advice: Advice | null): string =>
  advice
    ? `Low light. You can still reach ${GOAL_TEXT[advice.goal]}: ${
        advice.cost === 0
          ? 'all on lit trails'
          : `${advice.cost} dark ${advice.cost === 1 ? 'step' : 'steps'}`
      }.`
    : 'Low light. Lit trails still cost nothing, so look for a deed along them.';
