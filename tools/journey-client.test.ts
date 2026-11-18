import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportCheckpoint } from '../src/client/journey.ts';

test('the browser skips spectators, keeps events in order and continues after telemetry is unavailable', async (t) => {
  const calls: unknown[] = [];
  const finished = Promise.withResolvers<void>();
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, options: RequestInit) => {
      assert.equal(url, '/api/journey');
      assert.equal(typeof options.body, 'string');
      calls.push(JSON.parse(String(options.body)));
      if (calls.length === 1) throw new Error('offline');
      if (calls.length === 4) finished.resolve();
      return new Response(null, { status: 204 });
    }
  );
  const explorer = { loggedIn: true, week: 1, dayIdx: 3 };
  reportCheckpoint({ ...explorer, loggedIn: false }, 'entry');
  for (const checkpoint of [
    'entry',
    'walk',
    'walk',
    'light',
    'result',
  ] as const)
    reportCheckpoint(explorer, checkpoint);
  await finished.promise;
  assert.deepEqual(
    calls,
    ['entry', 'walk', 'light', 'result'].map((checkpoint) => ({
      checkpoint,
      week: 1,
      dayIdx: 3,
    }))
  );
});
