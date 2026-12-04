import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_W, caveDate, isAdjacent, regionOf } from '../../shared/cave.ts';
import {
  QUIET_LIGHT,
  caveOf,
  getRecap,
  getResult,
  getSession,
  keys,
  leaveLamp,
  placeSign,
  takeSteps,
  shadeRules,
} from './game.ts';
import { createMemoryStore } from './store.ts';
import { WIPE_CONFIRM_MS, confirmWipe, wipeWeek } from './wipe.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const DAY = 86_400_000;
const MONDAY = Date.UTC(2026, 10, 9, 12);
const TUESDAY = MONDAY + DAY;
const ada = { id: 't2_ada', name: 'ada' };
const bo = { id: 't2_bo', name: 'bo' };

const firstSteps = (floor: Uint8Array, from: number, n: number): number[] => {
  const path: number[] = [];
  const seen = new Set([from]);
  let at = from;
  while (path.length < n) {
    const next = [at + CAVE_W, at - 1, at + 1, at - CAVE_W].find(
      (t) =>
        floor[t] === 1 &&
        regionOf(t) === regionOf(from) &&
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

test('the wipe needs a second choice within a minute', async () => {
  const store = createMemoryStore();
  assert.equal(await confirmWipe(store, 't2_mod', MONDAY), false);
  assert.equal(await confirmWipe(store, 't2_mod', MONDAY + 1_000), true);
  // Used up: the next choice arms it again.
  assert.equal(await confirmWipe(store, 't2_mod', MONDAY + 2_000), false);
  // Too slow: arms again instead of wiping.
  assert.equal(
    await confirmWipe(store, 't2_mod', MONDAY + 3_000 + WIPE_CONFIRM_MS),
    false
  );
  // Another moderator's click never confirms someone else's.
  assert.equal(await confirmWipe(store, 't2_other', MONDAY + 2_500), false);
});

test('wiping the week starts a new cave and clears everyone’s progress', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(TUESDAY);
  const before = await caveOf(store, week);

  // Monday and Tuesday activity: steps, a sign, a lamp, trail credit.
  await takeSteps(
    store,
    ada,
    firstSteps(before.floor, before.entries[0] as number, 3),
    MONDAY
  );
  const tuesdayPath = firstSteps(before.floor, before.entries[1] as number, 4);
  await takeSteps(store, ada, tuesdayPath, TUESDAY);
  await placeSign(store, ada, 0, TUESDAY);
  await leaveLamp(store, ada, TUESDAY);
  await takeSteps(store, bo, tuesdayPath, TUESDAY);
  const lifeBefore = await store.hGet(keys.life(ada.id), 'tiles');
  const streakBefore = await store.hGetAll(keys.streak(ada.id));

  const out = await wipeWeek(store, TUESDAY);
  assert.deepEqual(out, { week, explorers: 2 });

  const after = await caveOf(store, week);
  assert.notEqual(after.seed, before.seed);
  const session = await getSession(store, ada, TUESDAY);
  assert.equal(session.pos, after.entries[1]);
  assert.equal(session.light, QUIET_LIGHT);
  assert.equal(session.firstVisit, true);
  assert.deepEqual(session.trod, []);
  assert.deepEqual(session.signs, []);
  assert.deepEqual(session.lamps, []);
  assert.equal(session.canLamp, true);
  assert.equal(session.community.mapped, 0);

  const result = await getResult(store, ada, TUESDAY);
  assert.equal(result.score, 0);
  assert.equal(result.explorers, 0);
  assert.equal(result.trailWalkers, 0);
  const recap = await getRecap(store, week, TUESDAY);
  assert.equal(recap.mapped, 0);
  assert.equal(recap.regions[0]?.relicBy, null);

  // Lifetime tiles and streaks are kept.
  assert.equal(await store.hGet(keys.life(ada.id), 'tiles'), lifeBefore);
  assert.deepEqual(await store.hGetAll(keys.streak(ada.id)), streakBefore);

  // Playing again after the wipe shows up as today's exploring.
  const fresh = firstSteps(after.floor, after.entries[1] as number, 1);
  await takeSteps(store, ada, fresh, TUESDAY);
  assert.equal(
    (await getSession(store, bo, TUESDAY)).community.explorersToday,
    1
  );
});

test('a quiet week with nobody playing wipes cleanly', async () => {
  const store = createMemoryStore();
  const out = await wipeWeek(store, MONDAY);
  assert.equal(out.explorers, 0);
  const session = await getSession(store, ada, MONDAY);
  assert.equal(session.light, QUIET_LIGHT);
});
