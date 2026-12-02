import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  THREAD_CLAIM_MS,
  THREAD_TEXT,
  shareThreadFor,
} from './share-thread.ts';
import { createMemoryStore } from './store.ts';

test('the thread is created once and reused', async () => {
  const store = createMemoryStore();
  let made = 0;
  const create = async () => `t1_thread${++made}`;
  assert.equal(await shareThreadFor(store, 't3_post', create), 't1_thread1');
  assert.equal(await shareThreadFor(store, 't3_post', create), 't1_thread1');
  assert.equal(made, 1);
  // Another post gets its own thread.
  assert.equal(await shareThreadFor(store, 't3_other', create), 't1_thread2');
});

test('two shares at once create one thread', async () => {
  const store = createMemoryStore();
  let made = 0;
  const create = async () => {
    made++;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return 't1_only';
  };
  const [a, b] = await Promise.all([
    shareThreadFor(store, 't3_post', create),
    shareThreadFor(store, 't3_post', create),
  ]);
  assert.equal(a, 't1_only');
  assert.equal(b, 't1_only');
  assert.equal(made, 1);
});

test('a failed creation can be retried', async () => {
  const store = createMemoryStore();
  await assert.rejects(
    shareThreadFor(store, 't3_post', async () => {
      throw new Error('Reddit is down');
    })
  );
  assert.equal(
    await shareThreadFor(store, 't3_post', async () => 't1_retry'),
    't1_retry'
  );
});

test('an abandoned claim is taken over after it goes stale', async () => {
  const store = createMemoryStore();
  await store.hSet('share-threads', { t3_post: 'pending:1000' });
  const later = () => 1000 + THREAD_CLAIM_MS + 1;
  assert.equal(
    await shareThreadFor(store, 't3_post', async () => 't1_new', later),
    't1_new'
  );
});

test('the pinned text points results to replies and talk to the top level', () => {
  assert.match(THREAD_TEXT, /Share your descent here/);
  assert.match(THREAD_TEXT, /replies to this comment/);
  assert.match(THREAD_TEXT, /carved at the entrance/);
});
