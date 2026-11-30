import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caveDate, isAdjacent, regionOf } from '../../shared/cave.ts';
import { caveOf, getResult, routeCard, takeSteps } from './game.ts';
import { createMemoryStore } from './store.ts';

const MONDAY = Date.UTC(2026, 10, 9, 12);
const ada = { id: 't2_ada', name: 'ada' };
const bo = { id: 't2_bo', name: 'bo' };

test('a short walk shows one cell per step', () => {
  assert.equal(routeCard(''), '');
  assert.equal(routeCard('ddfor'), '🟨🟨⬛🛢️💎');
});

test('a long walk folds into twelve cells and keeps the relic and flasks', () => {
  const log = 'f'.repeat(30) + 'd'.repeat(30) + 'o' + 'd'.repeat(10) + 'r';
  const card = routeCard(log);
  assert.equal([...card.matchAll(/🟨|⬛|🛢️|💎/gu)].length, 12);
  assert.ok(card.startsWith('⬛⬛⬛⬛'));
  assert.ok(card.endsWith('💎'));
  assert.ok(card.includes('🛢️'));
});

test('the share card shows the walk without saying where it went', async () => {
  const store = createMemoryStore();
  const date = caveDate(MONDAY);
  const cave = await caveOf(store, date.week);
  // Three dark steps from the entrance along open floor.
  const path: number[] = [];
  let at = cave.entries[0] as number;
  const seen = new Set([at]);
  while (path.length < 3) {
    const next = [at + 24, at - 1, at + 1, at - 24].find(
      (n) =>
        cave.floor[n] === 1 &&
        regionOf(n) === 0 &&
        isAdjacent(at, n) &&
        !seen.has(n)
    ) as number;
    path.push(next);
    seen.add(next);
    at = next;
  }
  await takeSteps(store, ada, path, MONDAY);
  await takeSteps(store, bo, path, MONDAY);

  const adaResult = await getResult(store, ada, MONDAY);
  const boResult = await getResult(store, bo, MONDAY);
  assert.equal(adaResult.route, '🟨🟨🟨');
  assert.equal(boResult.route, '⬛⬛⬛');
  assert.match(adaResult.shareText, /🧭 🟨🟨🟨/);
  assert.doesNotMatch(adaResult.shareText, /\d{3}/);
});
