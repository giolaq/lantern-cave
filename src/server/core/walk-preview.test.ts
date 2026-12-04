import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caveDate, CAVE_W, isAdjacent, regionOf } from '../../shared/cave.ts';
import { previewWalk } from '../../shared/walk.ts';
import { caveOf, getSession, keys, takeSteps, shadeRules } from './game.ts';
import { createMemoryStore } from './store.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const now = Date.UTC(2026, 10, 16, 12);
const { week, dayNum } = caveDate(now);
const player = { id: 't2_test', name: 'tester' };

for (const [name, light, litFlask, alreadyCollected, steps] of [
  ['last light reaches a flask', 1, false, false, 4],
  ['free trail to a flask at zero', 0, true, false, 4],
  ['dark flask at zero', 0, false, false, 0],
  ['previously collected flask', 1, true, true, 4],
  ['collected flask before an unaffordable tile', 1, false, true, 1],
] as const) {
  test(`route preview agrees with takeSteps: ${name}`, async () => {
    const store = createMemoryStore();
    await store.hSet('seeds', { [week]: 'route-flask-regression' });
    const cave = await caveOf(store, week);
    const plainNeighbors = (flask: number): number[] =>
      [flask - 1, flask + 1, flask - CAVE_W, flask + CAVE_W].filter(
        (tile) =>
          isAdjacent(tile, flask) &&
          regionOf(tile) === 0 &&
          cave.floor[tile] &&
          !cave.flasks[0]?.includes(tile) &&
          !cave.water.has(tile)
      );
    // A flask with two plain floor neighbours, so water stays out of the way.
    const flask = cave.flasks[0]?.find((f) => plainNeighbors(f).length >= 2);
    assert.ok(flask !== undefined);
    const neighbors = plainNeighbors(flask);
    const [from, beyond] = neighbors;
    assert.ok(from !== undefined && beyond !== undefined);
    // Cross the same flask twice to check both trail and refill accounting.
    const path = [flask, beyond, flask, beyond];
    await store.hSet(keys.player(dayNum, player.id), {
      pos: String(from),
      light: String(light),
      maxLight: '30',
      flasks: alreadyCollected ? String(flask) : '',
    });
    if (litFlask) await store.hSet(keys.trod(week), { [flask]: 'guide' });
    const session = await getSession(store, player, now);
    assert.equal(session.flasks.includes(flask), !alreadyCollected);
    const preview = previewWalk(
      path,
      session.light,
      new Set(session.trod),
      new Set(session.flasks),
      cave.water
    );
    const actual = await takeSteps(store, player, path, now);
    assert.deepEqual(preview.path, path.slice(0, steps));
    assert.equal(actual.pos, preview.path.at(-1) ?? from);
    assert.equal(actual.stopped, steps < path.length);
    assert.equal(preview.cost, actual.trodNew.length);
    assert.equal(
      preview.gained,
      actual.events.reduce(
        (gain, e) => gain + (e.type === 'flask' ? e.light : 0),
        0
      )
    );
    assert.equal(light - preview.cost + preview.gained, actual.light);
  });
}
