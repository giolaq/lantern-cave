import assert from 'node:assert/strict';
import { test } from 'node:test';
import { walkPose } from '../../shared/walk.ts';

const path = [11, 12, 13];

test('a frame stamped just before the walk began stays on the start tile', () => {
  // requestAnimationFrame can report a time slightly earlier than the key press.
  assert.deepEqual(walkPose(path, 10, -0.04), { a: 10, b: 11, frac: 0 });
  assert.deepEqual(walkPose(path, 10, -3), { a: 10, b: 11, frac: 0 });
});

test('the pose moves tile by tile and stops at the last one', () => {
  assert.deepEqual(walkPose(path, 10, 0.5), { a: 10, b: 11, frac: 0.5 });
  assert.deepEqual(walkPose(path, 10, 1.25), { a: 11, b: 12, frac: 0.25 });
  assert.deepEqual(walkPose(path, 10, 9), { a: 12, b: 13, frac: 1 });
});

test('no pose for an empty walk or a broken clock', () => {
  assert.equal(walkPose([], 10, 0.5), null);
  assert.equal(walkPose(path, 10, Number.NaN), null);
  assert.equal(walkPose(path, 10, Number.POSITIVE_INFINITY), null);
});
