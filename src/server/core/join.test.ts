import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getResult, markJoined, shadeRules } from './game.ts';
import { createMemoryStore } from './store.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const NOW = Date.UTC(2026, 10, 9, 12);
const ada = { id: 't2_ada', name: 'ada' };

test('the Join button goes away once the player joins from the game', async () => {
  const store = createMemoryStore();
  const before = await getResult(store, ada, NOW);
  assert.equal(before.joined, false);
  // The server fills in the subreddit; the core result has none.
  assert.equal(before.subreddit, null);

  await markJoined(store, ada.id);
  assert.equal((await getResult(store, ada, NOW)).joined, true);
  // Joining lasts across days.
  assert.equal((await getResult(store, ada, NOW + 86_400_000)).joined, true);
});
