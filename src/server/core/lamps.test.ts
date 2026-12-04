import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_W, caveDate, isAdjacent, regionOf } from '../../shared/cave.ts';
import { previewWalk } from '../../shared/walk.ts';
import {
  GameError,
  LAMP_MAX,
  LAMP_SCORE,
  TRAIL_SCORE,
  caveOf,
  getResult,
  getSession,
  keys,
  leaveLamp,
  refillLight,
  takeSteps,
  shadeRules,
} from './game.ts';
import { createMemoryStore } from './store.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const DAY = 86_400_000;
const MONDAY = Date.UTC(2026, 10, 9, 12);
const ada = { id: 't2_ada', name: 'ada' };
const bo = { id: 't2_bo', name: 'bo' };

/** A few steps from today's entrance, away from deep water. */
const shortWalk = (
  floor: Uint8Array,
  water: ReadonlySet<number>,
  from: number,
  steps: number
): number[] => {
  const path: number[] = [];
  const seen = new Set([from]);
  let at = from;
  while (path.length < steps) {
    const next = [at + CAVE_W, at - 1, at + 1, at - CAVE_W].find(
      (n) =>
        floor[n] === 1 &&
        regionOf(n) === regionOf(from) &&
        isAdjacent(at, n) &&
        !seen.has(n) &&
        !water.has(n)
    );
    if (next === undefined) break;
    path.push(next);
    seen.add(next);
    at = next;
  }
  return path;
};

test('a lamp holds the light you leave, up to the cap, once a day', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(MONDAY);
  const cave = await caveOf(store, week);
  await assert.rejects(leaveLamp(store, ada, MONDAY), GameError);

  const path = shortWalk(cave.floor, cave.water, cave.entries[0] as number, 3);
  const walked = await takeSteps(store, ada, path, MONDAY);
  const out = await leaveLamp(store, ada, MONDAY);
  const left = Math.min(walked.light, LAMP_MAX);
  assert.equal(out.lamp.light, left);
  assert.equal(out.lamp.idx, walked.pos);
  assert.equal(out.light, walked.light - left);
  await assert.rejects(leaveLamp(store, ada, MONDAY), GameError);

  const mine = await getSession(store, ada, MONDAY);
  assert.equal(mine.canLamp, false);
  assert.deepEqual(mine.lamps, [
    { idx: walked.pos, light: left, by: 'ada', mine: true },
  ]);
});

test('the next explorer picks the lamp up and the giver is thanked', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(MONDAY);
  const cave = await caveOf(store, week);
  const path = shortWalk(cave.floor, cave.water, cave.entries[0] as number, 3);
  await takeSteps(store, ada, path, MONDAY);
  const { lamp } = await leaveLamp(store, ada, MONDAY);
  const adaBefore = (await store.zScore(keys.leaders(week), ada.id)) ?? 0;

  // Walking back over your own lamp leaves it where it is.
  await takeSteps(store, ada, [path[1] as number, lamp.idx], MONDAY);
  assert.equal((await getSession(store, bo, MONDAY)).lamps.length, 1);

  const start = await getSession(store, bo, MONDAY);
  const preview = previewWalk(
    path,
    start.light,
    new Set(start.trod),
    new Set(start.flasks),
    cave.water,
    new Map([[lamp.idx, lamp.light]])
  );
  const picked = await takeSteps(store, bo, path, MONDAY);
  assert.deepEqual(
    picked.events.find((e) => e.type === 'lamp'),
    { type: 'lamp', idx: lamp.idx, light: lamp.light, by: 'ada' }
  );
  const flasks = picked.events.reduce(
    (sum, e) => sum + (e.type === 'flask' ? e.light : 0),
    0
  );
  assert.equal(picked.light, start.light + lamp.light + flasks);
  assert.ok(preview.gained >= lamp.light);
  assert.deepEqual(picked.lamps, []);
  assert.equal(
    (await store.zScore(keys.leaders(week), ada.id)) ?? 0,
    // bo walked ada's trail to get there, so ada is thanked for both.
    adaBefore + LAMP_SCORE + TRAIL_SCORE
  );

  // Only one explorer gets it.
  await refillLight(store, bo, MONDAY);
  const again = await takeSteps(
    store,
    bo,
    [path[1] as number, lamp.idx],
    MONDAY
  );
  assert.equal(again.events.filter((e) => e.type === 'lamp').length, 0);

  const result = await getResult(store, ada, MONDAY);
  assert.deepEqual(result.lampCarriers, ['bo']);
  assert.match(result.shareText, /🕯️ u\/bo took up my lamp/);
  const boResult = await getResult(store, bo, MONDAY);
  assert.match(boResult.route, /🕯️/);
});

test('a lamp left today waits for tomorrow’s explorers', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(MONDAY);
  const cave = await caveOf(store, week);
  const path = shortWalk(cave.floor, cave.water, cave.entries[0] as number, 2);
  await takeSteps(store, ada, path, MONDAY);
  const { lamp } = await leaveLamp(store, ada, MONDAY);

  const tuesday = await getSession(store, ada, MONDAY + DAY);
  assert.equal(tuesday.canLamp, true);
  const boTuesday = await getSession(store, bo, MONDAY + DAY);
  assert.equal(boTuesday.pos, cave.entries[1]);
  // The lamp is still on the map, stored for the week.
  assert.ok(await store.hGet(keys.lamps(week), String(lamp.idx)));
  assert.equal(
    await store.hGet(keys.lampsTaken(week), String(lamp.idx)),
    undefined
  );
});
