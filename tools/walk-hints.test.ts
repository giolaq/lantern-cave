import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWalkHints } from '../src/client/walk-hints.ts';

test('a blocked step leaves both lessons available, including free travel before spending light', () => {
  const hint = createWalkHints({ dark: true, trail: true });
  assert.equal(hint(0, 0, null), null);
  assert.match(hint(1, 0, 'moth') ?? '', /trail u\/moth lit cost you nothing/);
  assert.equal(hint(2, 0, null), null);
  assert.match(hint(1, 1, null) ?? '', /burned 1 light/);
  assert.equal(hint(1, 1, null), null);
});

test('a mixed first walk explains both costs together, once', () => {
  const hint = createWalkHints({ dark: true, trail: true });
  assert.match(hint(3, 2, null) ?? '', /burned 1 light.*cost nothing/i);
  assert.equal(hint(3, 2, null), null);
});

test('reopening restores only the lessons the session still needs', () => {
  const resumed = createWalkHints({ dark: true, trail: false });
  assert.equal(resumed(1, 0, 'moth'), null);
  assert.match(resumed(1, 1, null) ?? '', /burned 1 light/);
  const veteran = createWalkHints({ dark: false, trail: false });
  assert.equal(veteran(2, 1, 'moth'), null);
});
