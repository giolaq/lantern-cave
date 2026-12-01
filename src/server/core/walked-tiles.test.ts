import assert from 'node:assert/strict';
import { test } from 'node:test';
import { walkedTiles } from '../../shared/walk.ts';

const rubble = new Set([40]);

test('pushing rubble from next door moves nowhere', () => {
  assert.deepEqual(walkedTiles([40], rubble), []);
});

test('walking up to rubble stops on the tile before it', () => {
  assert.deepEqual(walkedTiles([38, 39, 40], rubble), [38, 39]);
});

test('a walk without rubble at the end is unchanged', () => {
  assert.deepEqual(walkedTiles([38, 39], rubble), [38, 39]);
  assert.deepEqual(walkedTiles([], rubble), []);
});
