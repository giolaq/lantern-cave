import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sessionLoader } from '../src/client/session-loader.ts';

test('a failed session can be retried repeatedly and slow retries restore only once', async () => {
  const states: string[] = [];
  let requests = 0;
  let finish = () => {};
  const load = sessionLoader(
    async () => {
      if (++requests <= 2) throw new Error('offline');
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
    },
    (state) => states.push(state)
  );
  await load();
  await load();
  const pending = load();
  await load();
  finish();
  await pending;
  await load();
  assert.equal(requests, 3);
  assert.deepEqual(states, [
    'loading',
    'failed',
    'loading',
    'failed',
    'loading',
    'ready',
  ]);
});
