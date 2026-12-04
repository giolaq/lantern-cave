import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caveDate, isAdjacent, regionOf } from '../../shared/cave.ts';
import { caveOf, getResult, routeCard, takeSteps, shadeRules } from './game.ts';
import { createMemoryStore } from './store.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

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
  // The first three steps of the shortest way to the relic.
  const entry = cave.entries[0] as number;
  const relic = cave.relics[0] as number;
  const prev = new Map<number, number>([[entry, entry]]);
  const queue = [entry];
  for (let q = 0; q < queue.length && !prev.has(relic); q++) {
    const at = queue[q] as number;
    for (const n of [at + 24, at - 1, at + 1, at - 24]) {
      if (cave.floor[n] !== 1 || regionOf(n) !== 0 || prev.has(n)) continue;
      if (!isAdjacent(at, n)) continue;
      prev.set(n, at);
      queue.push(n);
    }
  }
  const full: number[] = [];
  for (let t = relic; t !== entry; t = prev.get(t) as number) full.unshift(t);
  const path = full.slice(0, 3);
  await takeSteps(store, ada, path, MONDAY);
  await takeSteps(store, bo, path, MONDAY);

  const adaResult = await getResult(store, ada, MONDAY);
  const boResult = await getResult(store, bo, MONDAY);
  assert.equal(adaResult.route, '🟨🟨🟨');
  assert.equal(boResult.route, '⬛⬛⬛');
  assert.match(adaResult.shareText, /🧭 🟨🟨🟨/);
  assert.doesNotMatch(adaResult.shareText, /\d{3}/);
});
