import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAVE_W,
  REGION_COUNT,
  REGION_H,
  WATER_COST,
  caveDate,
  generateCave,
  idxY,
  isAdjacent,
  regionOf,
} from '../../shared/cave.ts';
import {
  ECHO_SCORE,
  RUBBLE_SCORE,
  caveOf,
  getSession,
  keys,
  refillLight,
  takeSteps,
} from './game.ts';
import { type Store, createMemoryStore } from './store.ts';

const MONDAY = Date.UTC(2026, 10, 9, 12);
const ada = { id: 't2_ada', name: 'ada' };
const bo = { id: 't2_bo', name: 'bo' };

/** Shortest walk inside one region, avoiding the given tiles except the target. */
const route = (
  floor: Uint8Array,
  from: number,
  to: number,
  avoid: ReadonlySet<number> = new Set()
): number[] => {
  const region = regionOf(from);
  const prev = new Map<number, number>([[from, from]]);
  const queue = [from];
  for (let q = 0; q < queue.length && !prev.has(to); q++) {
    const at = queue[q] as number;
    for (const n of [at + CAVE_W, at - CAVE_W, at - 1, at + 1]) {
      if (floor[n] !== 1 || regionOf(n) !== region || prev.has(n)) continue;
      if (!isAdjacent(at, n) || (avoid.has(n) && n !== to)) continue;
      prev.set(n, at);
      queue.push(n);
    }
  }
  if (!prev.has(to)) return [];
  const path: number[] = [];
  for (let t = to; t !== from; t = prev.get(t) as number) path.unshift(t);
  return path;
};

const walkLit = async (
  store: Store,
  who: { id: string; name: string },
  path: number[]
) => {
  const events = [];
  let last = null;
  for (let i = 0; i < path.length; i += 10) {
    await refillLight(store, who, MONDAY);
    last = await takeSteps(store, who, path.slice(i, i + 10), MONDAY);
    events.push(...last.events);
  }
  return { events, last };
};

test('features never cut the way to a relic, echo, flask or exit', () => {
  for (let n = 0; n < 60; n++) {
    const cave = generateCave(`features-${n}`);
    for (let r = 0; r < REGION_COUNT; r++) {
      const entry = cave.entries[r] as number;
      const bottom = r * REGION_H + REGION_H - 1;
      const targets = [
        cave.relics[r] as number,
        cave.echoes[r] as number,
        ...(cave.flasks[r] as number[]),
      ];
      for (const t of targets) {
        assert.ok(!cave.rubble.has(t) && !cave.water.has(t));
        assert.ok(route(cave.floor, entry, t, cave.rubble).length > 0);
      }
      assert.notEqual(cave.echoes[r], cave.relics[r]);
      if (r < REGION_COUNT - 1) {
        const exit = [...Array(CAVE_W).keys()]
          .map((x) => bottom * CAVE_W + x)
          .find((i) => cave.floor[i] === 1) as number;
        assert.equal(idxY(exit), bottom);
        assert.ok(route(cave.floor, entry, exit, cave.rubble).length > 0);
      }
    }
  }
});

test('features are laid over the cave without moving it', () => {
  const a = generateCave('same-seed');
  const b = generateCave('same-seed');
  assert.deepEqual([...a.water], [...b.water]);
  assert.deepEqual([...a.rubble], [...b.rubble]);
  assert.deepEqual(a.echoes, b.echoes);
  for (const i of [...a.water, ...a.rubble]) assert.equal(a.floor[i], 1);
});

test('a dark water tile costs two light, and lit water is free', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(MONDAY);
  const cave = await caveOf(store, week);
  // A water tile on the edge of its pool, reachable without crossing other water.
  const blocked = new Set([...cave.rubble, ...cave.water]);
  const way = (i: number) =>
    route(cave.floor, cave.entries[0] as number, i, blocked);
  const pool = [...cave.water].find(
    (i) => regionOf(i) === 0 && way(i).length > 0
  ) as number;
  const path = way(pool);
  assert.ok(path.length > 0);
  const before = path.slice(0, -1);
  await store.hSet(
    keys.trod(week),
    Object.fromEntries(before.map((i) => [String(i), 'guide']))
  );
  const start = await getSession(store, ada, MONDAY);
  const out = await takeSteps(store, ada, path, MONDAY);
  assert.deepEqual(out.trodNew, [pool]);
  // Flasks on the lit approach still give light.
  const gained = out.events.reduce(
    (sum, e) => sum + (e.type === 'flask' ? e.light : 0),
    0
  );
  assert.equal(out.light, start.light - WATER_COST + gained);
  assert.ok(out.tiles.water.includes(pool));

  const back = await takeSteps(store, bo, path, MONDAY);
  assert.deepEqual(back.trodNew, []);
});

test('rubble needs two different explorers, and both score', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(MONDAY);
  const cave = await caveOf(store, week);
  const pile = [...cave.rubble].find((i) => regionOf(i) === 0);
  if (pile === undefined) return;
  const path = route(cave.floor, cave.entries[0] as number, pile, cave.rubble);
  const approach = path.slice(0, -1);
  await walkLit(store, ada, approach);
  await walkLit(store, bo, approach);
  const adaScore = (await store.zScore(keys.leaders(week), ada.id)) ?? 0;
  const boScore = (await store.zScore(keys.leaders(week), bo.id)) ?? 0;

  const loosen = await takeSteps(store, ada, [pile], MONDAY);
  assert.equal(loosen.stopped, true);
  assert.notEqual(loosen.pos, pile);
  assert.deepEqual(
    loosen.events.find((e) => e.type === 'rubble'),
    { type: 'rubble', idx: pile, state: 'loose', with: null }
  );
  assert.ok(loosen.tiles.loose.includes(pile));

  const again = await takeSteps(store, ada, [pile], MONDAY);
  assert.deepEqual(
    again.events.find((e) => e.type === 'rubble'),
    { type: 'rubble', idx: pile, state: 'wait', with: null }
  );

  const clear = await takeSteps(store, bo, [pile], MONDAY);
  assert.deepEqual(
    clear.events.find((e) => e.type === 'rubble'),
    { type: 'rubble', idx: pile, state: 'clear', with: 'ada' }
  );
  assert.ok(!clear.tiles.rubble.includes(pile));
  assert.equal(
    (await store.zScore(keys.leaders(week), ada.id)) ?? 0,
    adaScore + RUBBLE_SCORE
  );
  assert.equal(
    (await store.zScore(keys.leaders(week), bo.id)) ?? 0,
    boScore + RUBBLE_SCORE
  );

  const through = await takeSteps(store, bo, [pile], MONDAY);
  assert.equal(through.pos, pile);
});

test('the echo wakes once the relic is found, then pays once', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(MONDAY);
  const cave = await caveOf(store, week);
  const entry = cave.entries[0] as number;
  const relic = cave.relics[0] as number;
  const echo = cave.echoes[0] as number;

  // Before anyone finds the relic, the echo is asleep.
  const toEcho = route(cave.floor, entry, echo, cave.rubble);
  const early = await walkLit(store, bo, toEcho);
  assert.equal(early.events.filter((e) => e.type === 'echo').length, 0);
  assert.ok(!early.last?.relics.some((r) => r.echo));

  const toRelic = route(cave.floor, entry, relic, cave.rubble);
  await walkLit(store, ada, toRelic);
  const fromRelic = route(cave.floor, relic, echo, cave.rubble);
  const found = await walkLit(store, ada, fromRelic);
  assert.deepEqual(
    found.events.filter((e) => e.type === 'echo'),
    [{ type: 'echo', region: 0, first: true }]
  );
  assert.ok(found.last?.relics.some((r) => r.echo && r.foundBy === 'ada'));
  assert.equal(found.last?.hint.dir, null);
  assert.ok(ECHO_SCORE > 0);
});
