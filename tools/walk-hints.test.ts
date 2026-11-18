import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWalkHints } from '../src/client/walk-hints.ts';

test('a blocked step leaves both lessons available, including free travel before spending light', () => {
  const hint = createWalkHints();
  assert.equal(hint(0, 0, null), null);
  assert.match(hint(1, 0, 'moth') ?? '', /u\/moth.*free/);
  assert.equal(hint(2, 0, null), null);
  assert.match(hint(1, 1, null) ?? '', /cost 1 light/);
  assert.equal(hint(1, 1, null), null);
});

test('a mixed first walk explains both costs together, once', () => {
  const hint = createWalkHints();
  assert.match(hint(3, 2, null) ?? '', /cost 1 light.*trails were free/i);
  assert.equal(hint(3, 2, null), null);
});
