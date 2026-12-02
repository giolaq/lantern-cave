import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toIdx } from '../../shared/cave.ts';
import { adviceText, lowLightAdvice } from '../../shared/advice.ts';

// A straight corridor along row 5, from x = 2 to x = 12.
const corridor = new Set(Array.from({ length: 11 }, (_, i) => toIdx(2 + i, 5)));
const base = {
  pos: toIdx(2, 5),
  light: 4,
  isFloor: (i: number) => corridor.has(i),
  trod: new Set<number>(),
  flasks: new Set<number>(),
  relic: null,
  depthRow: null,
};

test('advice finds a flask within the remaining light', () => {
  const advice = lowLightAdvice({ ...base, flasks: new Set([toIdx(5, 5)]) });
  assert.deepEqual(advice, { goal: 'flask', cost: 3 });
  assert.equal(
    adviceText(advice),
    'Low light. You can still reach an oil flask: 3 dark steps.'
  );
});

test('advice ignores goals the light cannot reach', () => {
  const advice = lowLightAdvice({ ...base, flasks: new Set([toIdx(9, 5)]) });
  assert.equal(advice, null);
  assert.match(adviceText(advice), /Lit trails still cost nothing/);
});

test('lit trails cost nothing on the way', () => {
  const trod = new Set([3, 4, 5, 6, 7, 8].map((x) => toIdx(x, 5)));
  const advice = lowLightAdvice({
    ...base,
    light: 1,
    trod,
    flasks: new Set([toIdx(9, 5)]),
  });
  assert.deepEqual(advice, { goal: 'flask', cost: 1 });
});

test('the relic comes before a closer flask', () => {
  const advice = lowLightAdvice({
    ...base,
    flasks: new Set([toIdx(3, 5)]),
    relic: toIdx(6, 5),
  });
  assert.deepEqual(advice, { goal: 'relic', cost: 4 });
});

test('the depth deed counts any tile on its row', () => {
  const floor = new Set([...corridor, toIdx(4, 6), toIdx(4, 7)]);
  const advice = lowLightAdvice({
    ...base,
    isFloor: (i) => floor.has(i),
    depthRow: 7,
  });
  assert.deepEqual(advice, { goal: 'depth', cost: 4 });
});
