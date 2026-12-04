import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_W, caveDate, isAdjacent, regionOf } from '../../shared/cave.ts';
import {
  FIRST_BONUS,
  RELIC_SCORE,
  TRAIL_SCORE,
  caveOf,
  getResult,
  keys,
  refillLight,
  takeSteps,
  watchOf,
  shadeRules,
} from './game.ts';
import { type Store, createMemoryStore } from './store.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Monday 9 November 2026, 01:00 UTC: the night watch of day one. */
const MONDAY_NIGHT = Date.UTC(2026, 10, 9, 1);
const ada = { id: 't2_ada', name: 'ada' };
const bo = { id: 't2_bo', name: 'bo' };
const cy = { id: 't2_cy', name: 'cy' };

/** Shortest walk between two tiles of one region. */
const route = (
  { floor }: { floor: Uint8Array },
  from: number,
  to: number,
  region: number
): number[] => {
  const prev = new Map<number, number>([[from, from]]);
  const queue = [from];
  for (let i = 0; i < queue.length && !prev.has(to); i++) {
    const cur = queue[i] as number;
    for (const n of [cur - CAVE_W, cur + CAVE_W, cur - 1, cur + 1]) {
      if (floor[n] !== 1 || regionOf(n) !== region || prev.has(n)) continue;
      if (!isAdjacent(cur, n)) continue;
      prev.set(n, cur);
      queue.push(n);
    }
  }
  if (!prev.has(to)) return [];
  const path: number[] = [];
  for (let t = to; t !== from; t = prev.get(t) as number) path.unshift(t);
  return path;
};

/** Walks a route, refilling the lantern as a moderator would, so any route can be lit. */
const walkLit = async (
  store: Store,
  who: { id: string; name: string },
  path: number[],
  now: number
) => {
  const events = [];
  for (let i = 0; i < path.length; i += 20) {
    await refillLight(store, who, now);
    const out = await takeSteps(store, who, path.slice(i, i + 20), now);
    events.push(...out.events);
  }
  return events;
};

const scoreOf = async (store: Store, week: number, id: string) =>
  (await store.zScore(keys.leaders(week), id)) ?? 0;

test('the watch is the six-hour UTC slot of the moment', () => {
  assert.equal(watchOf(Date.UTC(2026, 10, 9, 0)), 'night');
  assert.equal(watchOf(Date.UTC(2026, 10, 9, 6)), 'dawn');
  assert.equal(watchOf(Date.UTC(2026, 10, 9, 13)), 'day');
  assert.equal(watchOf(Date.UTC(2026, 10, 9, 23, 59)), 'dusk');
});

test('walking someone’s trail credits them once per walker per day', async () => {
  const store = createMemoryStore();
  const date = caveDate(MONDAY_NIGHT);
  const cave = await caveOf(store, date.week);
  const path = route(
    cave,
    cave.entries[0] as number,
    cave.relics[0] as number,
    0
  ).slice(0, 8);

  await takeSteps(store, ada, path, MONDAY_NIGHT);
  const adaBefore = await scoreOf(store, date.week, ada.id);

  // bo walks ada's whole trail twice; ada is thanked once.
  await takeSteps(store, bo, path, MONDAY_NIGHT);
  await takeSteps(store, bo, [...path].reverse().slice(1), MONDAY_NIGHT);
  assert.equal(
    await scoreOf(store, date.week, ada.id),
    adaBefore + TRAIL_SCORE
  );

  // A second walker earns ada a second thanks.
  await takeSteps(store, cy, path, MONDAY_NIGHT);
  assert.equal(
    await scoreOf(store, date.week, ada.id),
    adaBefore + 2 * TRAIL_SCORE
  );
  // Walking your own trail earns nothing.
  await takeSteps(store, ada, [...path].reverse().slice(1), MONDAY_NIGHT);
  assert.equal(
    await scoreOf(store, date.week, ada.id),
    adaBefore + 2 * TRAIL_SCORE
  );

  const result = await getResult(store, ada, MONDAY_NIGHT);
  assert.equal(result.trailWalkers, 2);
  assert.match(result.shareText, /🤝 2 explorers walked my trails/);
  assert.equal((await getResult(store, bo, MONDAY_NIGHT)).trailWalkers, 0);

  // The next day bo can thank ada again.
  const tuesday = MONDAY_NIGHT + DAY;
  assert.equal(caveDate(tuesday).week, date.week);
  const tuesdayPath = route(
    cave,
    cave.entries[1] as number,
    cave.relics[1] as number,
    1
  ).slice(0, 3);
  await takeSteps(store, ada, tuesdayPath, tuesday);
  const adaTuesday = await scoreOf(store, date.week, ada.id);
  await takeSteps(store, bo, tuesdayPath, tuesday);
  assert.equal(
    await scoreOf(store, date.week, ada.id),
    adaTuesday + TRAIL_SCORE
  );
  assert.equal(
    await scoreOf(store, date.week, ada.id),
    adaTuesday + TRAIL_SCORE
  );
});

test('the first explorer to the relic in each watch earns a bonus', async () => {
  const store = createMemoryStore();
  const date = caveDate(MONDAY_NIGHT);
  const cave = await caveOf(store, date.week);
  const path = route(
    cave,
    cave.entries[0] as number,
    cave.relics[0] as number,
    0
  );

  const adaEvents = await walkLit(store, ada, path, MONDAY_NIGHT);
  assert.deepEqual(
    adaEvents.find((e) => e.type === 'relic'),
    { type: 'relic', region: 0, first: true, watch: 'night' }
  );

  // bo arrives later the same night: the relic deed, but no watch bonus.
  const boBefore = await scoreOf(store, date.week, bo.id);
  const boOut = await takeSteps(store, bo, path, MONDAY_NIGHT + HOUR);
  assert.deepEqual(
    boOut.events.find((e) => e.type === 'relic'),
    { type: 'relic', region: 0, first: false, watch: null }
  );
  const boRelicScore = (await scoreOf(store, date.week, bo.id)) - boBefore;

  // cy arrives in the dawn watch and is first of that watch.
  const dawn = MONDAY_NIGHT + 6 * HOUR;
  const cyBefore = await scoreOf(store, date.week, cy.id);
  const cyOut = await takeSteps(store, cy, path, dawn);
  assert.deepEqual(
    cyOut.events.find((e) => e.type === 'relic'),
    { type: 'relic', region: 0, first: false, watch: 'dawn' }
  );
  const cyRelicScore = (await scoreOf(store, date.week, cy.id)) - cyBefore;
  assert.equal(cyRelicScore - boRelicScore, FIRST_BONUS);
  assert.ok(boRelicScore >= RELIC_SCORE);
});
