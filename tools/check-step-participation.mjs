// Run the production step route with only the Reddit identity and store replaced.
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { isAdjacent } from '../src/shared/cave.ts';
import { createMemoryStore } from '../src/server/core/store.ts';

mock.method(Date, 'now', () => Date.UTC(2026, 10, 20, 12));
const redis = createMemoryStore();
const context = { userId: 't2_first' };
const reddit = {
  getCurrentUsername: async () => context.userId,
  getSnoovatarUrl: async () => null,
};
mock.module('@devvit/web/server', { namedExports: { context, reddit, redis } });
const { api } = await import('../src/server/routes/api.ts');
const request = async (path, body) => {
  const response = await api.request(
    path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
  );
  assert.equal(response.status, 200);
  return response.json();
};
const start = await request('/session');
for (const path of [[], [-1], [start.pos]]) {
  const out = await request('/step', { path });
  assert.equal(out.pos, start.pos);
  const current = await request('/session');
  assert.equal(current.firstVisit, true);
  assert.equal(current.streak, 0);
  assert.equal(current.community.explorersToday, 0);
}
const tile = start.tiles.floor.find(
  (i) => isAdjacent(i, start.pos) && !start.flasks.includes(i)
);
assert.ok(tile !== undefined);
const partial = await request('/step', { path: [tile, -1] });
assert.equal(partial.stopped, true);
assert.equal(partial.pos, tile);
assert.deepEqual(partial.trodNew, [tile]);
const first = await request('/end', {});
assert.equal(first.tilesToday, 1);
assert.equal(first.started, true);
assert.equal(first.streak, 1);
assert.equal(first.community.explorersToday, 1);
context.userId = 't2_second';
const guestStart = await request('/session');
const free = await request('/step', { path: [tile] });
assert.equal(free.pos, tile);
assert.equal(free.light, guestStart.light);
assert.deepEqual(free.trodNew, []);
const second = await request('/end', {});
assert.equal(second.started, true);
assert.equal(second.streak, 1);
assert.equal(second.community.explorersToday, 2);
console.log('Verified zero, partially accepted, and free walks through /step.');
