import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_W, caveDate, isAdjacent, regionOf } from '../../shared/cave.ts';
import {
  KINDLE_SCORE,
  LAMP_SCORE,
  TRAIL_SCORE,
  caveOf,
  getResult,
  getSession,
  kindleSign,
  leaveLamp,
  placeSign,
  shadeRules,
  takeSteps,
} from './game.ts';
import { type Store, createMemoryStore } from './store.ts';

// These tests check returning explorers; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const DAY = 86_400_000;
const MONDAY = Date.UTC(2026, 10, 9, 12);
const ada = { id: 't2_ada', name: 'ada' };
const bo = { id: 't2_bo', name: 'bo' };

/** A few steps from Monday's entrance. */
const mondayWalk = async (store: Store, steps: number): Promise<number[]> => {
  const cave = await caveOf(store, caveDate(MONDAY).week);
  const path: number[] = [];
  let at = cave.entries[0] as number;
  const seen = new Set([at]);
  while (path.length < steps) {
    const next = [at + CAVE_W, at - 1, at + 1, at - CAVE_W].find(
      (t) =>
        cave.floor[t] === 1 &&
        regionOf(t) === 0 &&
        isAdjacent(at, t) &&
        !seen.has(t)
    );
    if (next === undefined) break;
    path.push(next);
    seen.add(next);
    at = next;
  }
  return path;
};

/** One step from today's entrance, so an explorer counts as having played. */
const playToday = async (store: Store, who: typeof ada, time: number) => {
  const s = await getSession(store, who, time);
  const step = s.tiles.floor.find((t) => isAdjacent(s.pos, t)) as number;
  await takeSteps(store, who, [step], time);
};

test('new explorers get no report', async () => {
  const store = createMemoryStore();
  assert.equal((await getSession(store, ada, MONDAY)).away, null);
  assert.equal(
    (await getSession(store, { id: null, name: 'guest' }, MONDAY)).away,
    null
  );
});

test('a returning explorer hears who used their trails, lamp and sign, once', async () => {
  const store = createMemoryStore();
  const path = await mondayWalk(store, 3);
  await takeSteps(store, ada, path, MONDAY);
  await placeSign(store, ada, 0, MONDAY);
  await leaveLamp(store, ada, MONDAY);

  // bo follows: walks ada's trail, takes her lamp, kindles her sign.
  await takeSteps(store, bo, path, MONDAY);
  await kindleSign(store, bo, path[path.length - 1] as number, MONDAY);

  const tuesday = MONDAY + DAY;
  const away = (await getSession(store, ada, tuesday)).away;
  assert.ok(away);
  assert.equal(away.trailWalkers, 1);
  assert.deepEqual(away.lampTakers, ['bo']);
  assert.equal(away.kindles, 1);
  assert.equal(away.shielded, false);
  assert.equal(away.score, TRAIL_SCORE + LAMP_SCORE + KINDLE_SCORE);

  // Once a day: reopening the cave does not repeat it.
  assert.equal((await getSession(store, ada, tuesday + 60_000)).away, null);
});

test('nothing to tell means no report', async () => {
  const store = createMemoryStore();
  await takeSteps(store, ada, await mondayWalk(store, 2), MONDAY);
  assert.equal((await getSession(store, ada, MONDAY + DAY)).away, null);
});

test('the shield keeps a streak through one missed day a week', async () => {
  const store = createMemoryStore();
  await playToday(store, ada, MONDAY);
  await playToday(store, ada, MONDAY + DAY);
  assert.equal((await getResult(store, ada, MONDAY + DAY)).streak, 2);
  assert.equal((await getResult(store, ada, MONDAY + DAY)).shieldReady, true);

  // Miss Wednesday. On Thursday the shield covers it, and the report says so.
  const thursday = MONDAY + 3 * DAY;
  const session = await getSession(store, ada, thursday);
  assert.equal(session.streak, 2);
  assert.equal(session.away?.shielded, true);
  await playToday(store, ada, thursday);
  const result = await getResult(store, ada, thursday);
  assert.equal(result.streak, 3);
  assert.equal(result.shieldReady, false);

  // Miss Friday too. The shield is spent this week, so the streak starts over.
  const saturday = MONDAY + 5 * DAY;
  assert.equal((await getSession(store, ada, saturday)).streak, 0);
  await playToday(store, ada, saturday);
  assert.equal((await getResult(store, ada, saturday)).streak, 1);
});

test('a new week brings a new shield', async () => {
  const store = createMemoryStore();
  const sunday = MONDAY + 6 * DAY;
  // Spend this week's shield: play Thursday, miss Friday, play Saturday.
  await playToday(store, ada, MONDAY + 3 * DAY);
  await playToday(store, ada, MONDAY + 5 * DAY);
  assert.equal((await getResult(store, ada, MONDAY + 5 * DAY)).streak, 2);
  await playToday(store, ada, sunday);
  // Miss next Monday; Tuesday's new shield covers it.
  const nextTuesday = MONDAY + 8 * DAY;
  await playToday(store, ada, nextTuesday);
  assert.equal((await getResult(store, ada, nextTuesday)).streak, 4);
});
