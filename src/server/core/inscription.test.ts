import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caveDate } from '../../shared/cave.ts';
import { getSession, getSummary, shadeRules } from './game.ts';
import {
  type CommentLike,
  carveInscription,
  pickInscription,
} from './inscription.ts';
import { createMemoryStore } from './store.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const POST = 't3_abc';
const comment = (over: Partial<CommentLike>): CommentLike => ({
  body: 'Follow the dripping water',
  authorName: 'ada',
  score: 1,
  parentId: POST,
  removed: false,
  spam: false,
  ...over,
});

test('the highest-scored top-level comment is carved', () => {
  const pick = pickInscription(
    [
      comment({ body: 'Second best', score: 4, authorName: 'bo' }),
      comment({ body: 'Best of the day', score: 9 }),
      comment({ body: 'A reply', score: 50, parentId: 't1_xyz' }),
    ],
    POST,
    'lantern-cave'
  );
  assert.deepEqual(pick, { text: 'Best of the day', by: 'ada' });
});

test('result cards, the app, removed and spam comments are skipped', () => {
  const pick = pickInscription(
    [
      comment({ body: '🏮 **Lantern · Day 1**', score: 99 }),
      comment({ authorName: 'lantern-cave', score: 80 }),
      comment({ removed: true, score: 70 }),
      comment({ spam: true, score: 60 }),
      comment({ body: 'Kept', score: 1, authorName: 'cy' }),
    ],
    POST,
    'lantern-cave'
  );
  assert.deepEqual(pick, { text: 'Kept', by: 'cy' });
  assert.equal(pickInscription([], POST, 'lantern-cave'), null);
});

test('only the first line is carved, as plain text and at most 100 characters', () => {
  const pick = pickInscription(
    [
      comment({
        body: '\n**Go** [left](https://example.com) at the _fork_ https://x.y\nsecond line',
      }),
    ],
    POST,
    'lantern-cave'
  );
  assert.deepEqual(pick, { text: 'Go left at the fork', by: 'ada' });

  const long = pickInscription(
    [comment({ body: 'a'.repeat(140) })],
    POST,
    'lantern-cave'
  );
  assert.equal(long?.text.length, 100);
  assert.ok(long?.text.endsWith('...'));
  assert.equal(
    pickInscription([comment({ body: 'ok' })], POST, 'lantern-cave'),
    null
  );
});

test('today’s inscription reaches the splash and the cave', async () => {
  const store = createMemoryStore();
  const now = Date.UTC(2026, 10, 10, 12);
  const player = { id: 't2_ada', name: 'ada' };
  assert.equal((await getSession(store, player, now)).inscription, null);
  await carveInscription(store, caveDate(now).dayNum, {
    text: 'Mind the water',
    by: 'bo',
  });
  const expected = { text: 'Mind the water', by: 'bo' };
  assert.deepEqual(
    (await getSession(store, player, now)).inscription,
    expected
  );
  assert.deepEqual(
    (await getSummary(store, player, now)).inscription,
    expected
  );
  const tomorrow = now + 86_400_000;
  assert.equal((await getSession(store, player, tomorrow)).inscription, null);
});
