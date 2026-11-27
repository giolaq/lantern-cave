import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caveDate } from '../src/shared/cave.ts';
import {
  nextOpening,
  resultOpeningFor,
} from '../src/client/result-countdown.ts';

test('a pending region keeps a positive countdown until the opening instant', () => {
  const region = 'Painted Hall';
  assert.deepEqual(nextOpening(region, 3_600_001), {
    text: 'Painted Hall opens in 1h 01m.',
    delay: 1,
  });
  assert.deepEqual(nextOpening(region, 60_001), {
    text: 'Painted Hall opens in 2m.',
    delay: 1,
  });
  assert.deepEqual(nextOpening(region, 29_000), {
    text: 'Painted Hall opens within a minute.',
    delay: 29_000,
  });
  assert.deepEqual(nextOpening(region, 1), {
    text: 'Painted Hall opens within a minute.',
    delay: 1,
  });
  assert.deepEqual(nextOpening(region, 0), {
    text: 'Painted Hall is open.',
    delay: 0,
  });
});

test('Sunday countdown opens the weekly cave and survives a long suspension', () => {
  assert.deepEqual(nextOpening(null, 60_000), {
    text: 'A new weekly cave opens within a minute.',
    delay: 60_000,
  });
  assert.deepEqual(nextOpening(null, -1), {
    text: 'A new weekly cave is open.',
    delay: 0,
  });
  assert.deepEqual(nextOpening('Old region', -86_400_000), {
    text: 'Today’s lantern is ready.',
    delay: 0,
  });
});

test('a response delivered after midnight keeps the cutoff of its original snapshot', () => {
  const resetsAt = Date.UTC(2026, 10, 23);
  const snapshot = { resetsAt, todayRegion: 'The Heart', tomorrowRegion: null };
  const sunday = caveDate(resetsAt - 5);
  const opening = resultOpeningFor(snapshot, sunday);
  assert.equal(opening.deadline, resetsAt);
  assert.equal(
    nextOpening(opening.region, opening.deadline - (resetsAt + 500)).text,
    'A new weekly cave is open.'
  );
});

test('opening progress on an older map after Monday or a daily reset offers the current descent', () => {
  const monday = Date.UTC(2026, 10, 23);
  const day = 86_400_000;
  const sundaySession = caveDate(monday - 1);
  const mondayResult = {
    resetsAt: monday + day,
    todayRegion: 'The Mouth',
    tomorrowRegion: 'Stairs',
  };
  assert.deepEqual(resultOpeningFor(mondayResult, sundaySession), {
    deadline: monday,
    region: null,
  });
  const tuesdayResult = {
    resetsAt: monday + 2 * day,
    todayRegion: 'Stairs',
    tomorrowRegion: 'Gallery',
  };
  assert.deepEqual(resultOpeningFor(tuesdayResult, sundaySession), {
    deadline: monday + day,
    region: 'Stairs',
  });
});
