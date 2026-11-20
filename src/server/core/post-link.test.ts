import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caveDate } from '../../shared/cave.ts';
import { createMemoryStore } from './store.ts';
import { todayPostLink } from './post-link.ts';

test('a saved Friday post reaches the right discussion after daily and Monday rollovers', async () => {
  const store = createMemoryStore();
  const sub = 'lantern_cave_dev';
  const friday = Date.UTC(2026, 10, 20, 23, 59);
  const saturday = Date.UTC(2026, 10, 21);
  const monday = Date.UTC(2026, 10, 23);
  const from = 't3_abc';
  for (const [now, id] of [
    [friday, from],
    [saturday, 't3_def'],
    [monday, 't3_123'],
  ] as const) {
    await store.hSet('posts', { [caveDate(now).dayNum]: id });
  }
  assert.equal(await todayPostLink(store, friday, sub, from), null);
  assert.equal(await todayPostLink(store, friday, sub, 'abc'), null);
  assert.equal(
    await todayPostLink(store, saturday, sub, from),
    'https://www.reddit.com/r/lantern_cave_dev/comments/def/'
  );
  assert.equal(
    await todayPostLink(store, monday, sub, from),
    'https://www.reddit.com/r/lantern_cave_dev/comments/123/'
  );
  assert.equal(
    await todayPostLink(store, monday, sub),
    await todayPostLink(store, monday, sub, from)
  );
});

test('an uncreated or pending post never becomes a navigation target', async () => {
  const store = createMemoryStore();
  const now = Date.UTC(2026, 10, 20);
  assert.equal(await todayPostLink(store, now, 'cave'), null);
  await store.hSet('posts', { [caveDate(now).dayNum]: 'pending' });
  assert.equal(await todayPostLink(store, now, 'cave'), null);
});
