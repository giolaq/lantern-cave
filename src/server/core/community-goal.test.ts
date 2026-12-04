import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caveDate, regionOf } from '../../shared/cave.ts';
import {
  GOAL_LIGHT,
  GOAL_SHARE,
  QUIET_LIGHT,
  caveOf,
  getSession,
  keys,
  shadeRules,
} from './game.ts';
import { type Store, createMemoryStore } from './store.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const DAY = 86_400_000;
const MONDAY = Date.UTC(2026, 10, 9, 12);
const TUESDAY = MONDAY + DAY;
const ada = { id: 't2_ada', name: 'ada' };

/** Marks the first `count` floor tiles of a region as walked. */
const lightRegion = async (
  store: Store,
  week: number,
  region: number,
  count: number
): Promise<void> => {
  const cave = await caveOf(store, week);
  const tiles: Record<string, string> = {};
  for (
    let i = 0;
    i < cave.floor.length && Object.keys(tiles).length < count;
    i++
  )
    if (cave.floor[i] === 1 && regionOf(i) === region) tiles[String(i)] = 'bo';
  await store.hSet(keys.trod(week), tiles);
};

test('reaching the goal warms everyone’s lantern the next day', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(MONDAY);
  const cave = await caveOf(store, week);
  const needed = Math.ceil((cave.floorCounts[0] as number) * GOAL_SHARE);

  await lightRegion(store, week, 0, needed - 1);
  const monday = await getSession(store, ada, MONDAY);
  assert.deepEqual(monday.community.goal, {
    mapped: needed - 1,
    needed,
    light: GOAL_LIGHT,
    warmedToday: false,
  });

  await lightRegion(store, week, 0, needed);
  const tuesday = await getSession(store, ada, TUESDAY);
  assert.equal(tuesday.community.goal.warmedToday, true);
  assert.equal(tuesday.maxLight, QUIET_LIGHT + GOAL_LIGHT);
  assert.equal(tuesday.light, QUIET_LIGHT + GOAL_LIGHT);
  assert.equal(tuesday.community.goal.mapped, 0);
});

test('falling short of the goal keeps the usual lantern', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(MONDAY);
  const cave = await caveOf(store, week);
  const needed = Math.ceil((cave.floorCounts[0] as number) * GOAL_SHARE);
  await lightRegion(store, week, 0, needed - 1);
  const tuesday = await getSession(store, ada, TUESDAY);
  assert.equal(tuesday.community.goal.warmedToday, false);
  assert.equal(tuesday.maxLight, QUIET_LIGHT);
});

test('Monday looks back at last week’s deepest region without inventing a cave', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(MONDAY);
  const first = await getSession(store, ada, MONDAY);
  assert.equal(first.community.goal.warmedToday, false);
  assert.equal(await store.hGet('seeds', String(week - 1)), undefined);

  const nextMonday = MONDAY + 7 * DAY;
  const lastWeek = await caveOf(store, week);
  const needed = Math.ceil((lastWeek.floorCounts[6] as number) * GOAL_SHARE);
  await lightRegion(store, week, 6, needed);
  const warmed = await getSession(store, ada, nextMonday);
  assert.equal(warmed.community.goal.warmedToday, true);
  assert.equal(warmed.maxLight, QUIET_LIGHT + GOAL_LIGHT);
});
