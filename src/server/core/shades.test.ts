import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAVE_W,
  REGION_COUNT,
  RELIC_MIN_LINE,
  SHADE_ROUTE,
  SHADE_SAFE_STEPS,
  caveDate,
  generateCave,
  idxX,
  idxY,
  isAdjacent,
  regionOf,
} from '../../shared/cave.ts';
import {
  SHADE_DAMAGE,
  SHADE_GRACE_MS,
  SHADE_TICK_MS,
  shadeTileAt,
  shadeTouches,
} from '../../shared/shades.ts';
import { STEP_MS } from '../../shared/walk.ts';
import { caveOf, getSession, keys, takeSteps } from './game.ts';
import { createMemoryStore } from './store.ts';

const MONDAY = Date.UTC(2026, 10, 9, 12);
const ada = { id: 't2_ada', name: 'ada' };

/** Walking steps from a tile within its region. */
const distances = (floor: Uint8Array, from: number): Map<number, number> => {
  const d = new Map([[from, 0]]);
  const q = [from];
  for (let i = 0; i < q.length; i++) {
    const c = q[i] as number;
    for (const n of [c + 1, c - 1, c + CAVE_W, c - CAVE_W]) {
      if (floor[n] !== 1 || regionOf(n) !== regionOf(from)) continue;
      if (!isAdjacent(c, n) || d.has(n)) continue;
      d.set(n, (d.get(c) as number) + 1);
      q.push(n);
    }
  }
  return d;
};

test('relics sit far from the entrance in a straight line', () => {
  for (let n = 0; n < 200; n++) {
    const cave = generateCave(`relic-line-${n}`);
    for (let r = 0; r < REGION_COUNT; r++) {
      const e = cave.entries[r] as number;
      const relic = cave.relics[r] as number;
      const line =
        Math.abs(idxX(e) - idxX(relic)) + Math.abs(idxY(e) - idxY(relic));
      assert.ok(line >= RELIC_MIN_LINE, `region ${r} relic ${line} tiles away`);
    }
  }
});

test('shades walk connected routes away from the entrance', () => {
  for (let n = 0; n < 60; n++) {
    const cave = generateCave(`shade-route-${n}`);
    assert.deepEqual(cave.shades, generateCave(`shade-route-${n}`).shades);
    for (const shade of cave.shades) {
      const near = distances(cave.floor, cave.entries[shade.region] as number);
      assert.ok(shade.route.length >= 2 && shade.route.length <= SHADE_ROUTE);
      shade.route.forEach((t, k) => {
        assert.equal(cave.floor[t], 1);
        assert.equal(regionOf(t), shade.region);
        assert.ok((near.get(t) ?? 0) >= SHADE_SAFE_STEPS);
        if (k > 0) assert.ok(isAdjacent(shade.route[k - 1] as number, t));
      });
    }
  }
});

test('a shade walks its route forwards and back, one tile per tick', () => {
  const shade = { route: [10, 11, 12], offset: 0 };
  const at = (tick: number) => shadeTileAt(shade, tick * SHADE_TICK_MS + 1);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(at), [10, 11, 12, 11, 10, 11]);
  const later = { route: [10, 11, 12], offset: 2 };
  assert.equal(shadeTileAt(later, 1), 12);
});

test('stepping onto a shade, or swapping places with it, is a touch', () => {
  const shade = { route: [20, 21], offset: 0 };
  // Tick 0: tile 20; tick 1: tile 21.
  assert.equal(shadeTouches(shade, 19, 20, 10, STEP_MS), true);
  assert.equal(shadeTouches(shade, 19, 18, 10, STEP_MS), false);
  // The shade moves 20 -> 21 while the explorer moves 21 -> 20.
  const swap = SHADE_TICK_MS + 50;
  assert.equal(shadeTouches(shade, 21, 20, swap, STEP_MS), true);
});

/** A moment, and the tile beside the shade, where walking onto the shade's tile meets it. */
const ambush = async () => {
  const store = createMemoryStore();
  const { week, dayNum } = caveDate(MONDAY);
  const cave = await caveOf(store, week);
  const shade = cave.shades.find((s) => s.region === 0);
  assert.ok(shade);
  // Arrive in the middle of a tick, so the shade stays put for the whole step.
  const arrive =
    Math.floor(MONDAY / SHADE_TICK_MS) * SHADE_TICK_MS + SHADE_TICK_MS / 2;
  const target = shadeTileAt(shade, arrive);
  const from = [target + 1, target - 1, target + CAVE_W, target - CAVE_W].find(
    (t) =>
      cave.floor[t] === 1 &&
      regionOf(t) === 0 &&
      isAdjacent(t, target) &&
      !cave.shades.some(
        (o) =>
          o.region === 0 &&
          [arrive, arrive - STEP_MS].some((m) => shadeTileAt(o, m) === t)
      )
  );
  assert.ok(from !== undefined);
  await store.hSet(keys.player(dayNum, ada.id), {
    pos: String(from),
    light: '30',
    maxLight: '30',
  });
  return { store, target, from, start: arrive - STEP_MS };
};

test('a shade that touches a walking explorer drains light and stops the walk', async () => {
  const { store, target, from, start } = await ambush();
  const out = await takeSteps(store, ada, [target], start);
  assert.deepEqual(
    out.events.find((e) => e.type === 'shade'),
    { type: 'shade', idx: target, light: SHADE_DAMAGE }
  );
  assert.equal(out.light, 30 - SHADE_DAMAGE);
  assert.equal(out.pos, from);
  assert.equal(out.stopped, true);
  // Saved: reopening shows the drained lantern.
  assert.equal((await getSession(store, ada, start)).light, 30 - SHADE_DAMAGE);

  // For a moment after a hit, shades cannot touch the explorer again.
  const again = await takeSteps(store, ada, [target], start + 1);
  assert.equal(again.events.filter((e) => e.type === 'shade').length, 0);
  assert.equal(again.pos, target);
  assert.ok(SHADE_GRACE_MS > STEP_MS);
});

test('a shade never drains below zero, and standing still is safe', async () => {
  const { store, target, start } = await ambush();
  const { dayNum } = caveDate(MONDAY);
  await store.hSet(keys.player(dayNum, ada.id), { light: '2' });
  const out = await takeSteps(store, ada, [target], start);
  assert.equal(out.light, 0);
  assert.deepEqual(
    out.events.find((e) => e.type === 'shade'),
    { type: 'shade', idx: target, light: 2 }
  );
  // Opening the cave while a shade passes costs nothing.
  const quiet = await ambush();
  const before = (await getSession(quiet.store, ada, quiet.start)).light;
  const later = await getSession(quiet.store, ada, quiet.start + 60_000);
  assert.equal(later.light, before);
});

test('the session sends the shades of the open regions and the server clock', async () => {
  const store = createMemoryStore();
  const tuesday = MONDAY + 86_400_000;
  const cave = await caveOf(store, caveDate(tuesday).week);
  const s = await getSession(store, ada, tuesday);
  assert.equal(s.serverNow, tuesday);
  assert.equal(
    s.shades.length,
    cave.shades.filter((shade) => shade.region <= 1).length
  );
});
