import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAVE_W,
  REGION_H,
  caveDate,
  isAdjacent,
  regionOf,
} from '../../shared/cave.ts';
import { THEMES } from '../../shared/themes.ts';
import { caveOf, getSummary, keys, takeSteps, shadeRules } from './game.ts';
import { createMemoryStore } from './store.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const TUESDAY = Date.UTC(2026, 10, 10, 12);
const ada = { id: 't2_ada', name: 'ada' };

test('the splash knows a newcomer from a returning explorer', async () => {
  const store = createMemoryStore();
  const guest = await getSummary(
    store,
    { id: null, name: 'traveller' },
    TUESDAY
  );
  assert.equal(guest.newcomer, true);
  assert.equal((await getSummary(store, ada, TUESDAY)).newcomer, true);

  const cave = await caveOf(store, caveDate(TUESDAY).week);
  const entry = cave.entries[1] as number;
  const step = [entry + 1, entry - 1, entry + CAVE_W].find(
    (t) => cave.floor[t] === 1 && regionOf(t) === 1 && isAdjacent(entry, t)
  ) as number;
  await takeSteps(store, ada, [step], TUESDAY);
  assert.equal((await getSummary(store, ada, TUESDAY)).newcomer, false);
});

test('the map preview holds only lit tiles of today’s region', async () => {
  const store = createMemoryStore();
  const { week } = caveDate(TUESDAY);
  // One lit tile in Monday's region, two in Tuesday's.
  const monday = 5 * CAVE_W + 3;
  const today = [(REGION_H + 2) * CAVE_W + 4, (REGION_H + 3) * CAVE_W + 4];
  await store.hSet(keys.trod(week), {
    [monday]: 'bo',
    [today[0] as number]: 'bo',
    [today[1] as number]: 'bo',
  });
  const s = await getSummary(store, ada, TUESDAY);
  assert.deepEqual(
    [...s.trail].sort((a, b) => a[1] - b[1]),
    [
      [4, 2],
      [4, 3],
    ]
  );
});

test('every theme names the place the button invites you into', () => {
  assert.deepEqual(
    Object.values(THEMES).map((t) => t.place),
    ['cave', 'forest', 'city']
  );
});
