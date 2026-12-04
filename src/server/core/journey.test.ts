import assert from 'node:assert/strict';
import { test } from 'node:test';
import { telemetry } from '@devvit/analytics/server/reddit';
import { TelemetryMock } from '@devvit/analytics/server/reddit/test';
import { Context, runWithContext } from '@devvit/server';
import {
  installGlobalConfig,
  makeConfig,
  MOCK_HEADERS,
} from '@devvit/shared-types/test/index.js';
import { caveDate, isAdjacent } from '../../shared/cave.ts';
import {
  isJourneyReport,
  type JourneyCheckpoint,
} from '../../shared/journey.ts';
import { journey } from '../routes/journey.ts';
import { getSession, keys, placeSign, takeSteps, shadeRules } from './game.ts';
import { createMemoryStore } from './store.ts';
import { recordCheckpoint } from './journey.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const now = Date.UTC(2026, 10, 18, 12);
const { dayNum, week, dayIdx } = caveDate(now);
const user = 't2_tester';
const DAY = 86_400_000;
const stored = () => {
  const values = new Map<string, { value: string; expires: number }>();
  let clock = now;
  return {
    ...createMemoryStore(),
    advanceTo: (time: number) => {
      clock = time;
    },
    get: async (key: string) => {
      const row = values.get(key);
      return row && row.expires > clock ? row.value : undefined;
    },
    set: async (
      key: string,
      value: string,
      options: { nx?: boolean; expiration: Date }
    ) => {
      const row = values.get(key);
      if (options.nx && row && row.expires > clock) return '';
      values.set(key, { value, expires: options.expiration.getTime() });
      return 'OK';
    },
  };
};

test('a returning explorer records one daily journey through the real SDK and a local plugin', async () => {
  const mock = new TelemetryMock();
  installGlobalConfig(
    makeConfig({
      plugins: { 'devvit.plugin.telemetry.TelemetryPlugin': mock.plugin },
    })
  );
  const store = stored();
  const record = (checkpoint: JourneyCheckpoint) =>
    recordCheckpoint(store, telemetry, user, { week, dayIdx, checkpoint }, now);
  await runWithContext(Context(MOCK_HEADERS), async () => {
    await Promise.all([record('entry'), record('entry')]);
    await record('walk');
    assert.equal(mock.getJourneys().length, 0);
    await store.hSet(keys.player(dayNum, user), {
      pos: '12',
      tiles: '0',
      light: '30',
    });
    await store.set(keys.journey(dayNum - 1, user), 'previous-journey', {
      expiration: new Date(now + DAY),
    });
    await Promise.all([record('walk'), record('walk')]);
    await record('light');
    await record('result');
    const [active] = mock.getJourneys();
    assert.ok(active);
    assert.equal(active.progressEvents.length, 0);
    assert.equal(active.endRequest, undefined);
    await store.hSet(keys.player(dayNum, user), { tiles: '1', light: '0' });
    await Promise.all([record('light'), record('light')]);
    await Promise.all([record('result'), record('result')]);
    await recordCheckpoint(
      store,
      telemetry,
      user,
      { week, dayIdx: dayIdx - 1, checkpoint: 'entry' },
      now
    );
    assert.equal(mock.getAppReadyEvents().length, 1);
    assert.equal(mock.getJourneys().length, 1);
    assert.deepEqual(
      active.interactionEvents.map((e) => e.action),
      ['next_day_return']
    );
    assert.deepEqual(
      active.progressEvents.map((e) => e.action),
      ['first_light_spent']
    );
    assert.equal(mock.getJourneys()[0]?.endRequest?.complete, true);
  });
});

test('placing a sign alone cannot enter the previous-day cohort; consecutive recorded walks count once', async () => {
  const store = stored();
  const mock = new TelemetryMock();
  installGlobalConfig(
    makeConfig({
      plugins: { 'devvit.plugin.telemetry.TelemetryPlugin': mock.plugin },
    })
  );
  const reportWalk = async (time: number) => {
    store.advanceTo(time);
    const date = caveDate(time);
    const explorer = { id: user, name: 'tester' };
    const session = await getSession(store, explorer, time);
    const next = session.tiles.floor.find((tile) =>
      isAdjacent(session.pos, tile)
    );
    assert.ok(next !== undefined);
    assert.equal((await takeSteps(store, explorer, [next], time)).pos, next);
    const report = {
      week: date.week,
      dayIdx: date.dayIdx,
      checkpoint: 'walk',
    } as const;
    await Promise.all([
      recordCheckpoint(store, telemetry, user, report, time),
      recordCheckpoint(store, telemetry, user, report, time),
    ]);
  };
  await runWithContext(Context(MOCK_HEADERS), async () => {
    await placeSign(store, { id: user, name: 'tester' }, 0, now);
    assert.ok(await store.zScore(keys.explorers(dayNum), user));
    await reportWalk(now + DAY);
    await reportWalk(now + 2 * DAY);
    await reportWalk(now + 4 * DAY);
    assert.deepEqual(
      mock.getJourneys().map((j) => j.interactionEvents.map((e) => e.action)),
      [[], ['next_day_return'], []]
    );
    assert.equal(await store.get(keys.journey(dayNum + 1, user)), undefined);
  });
});

test('a denied journey start never sends downstream milestones', async () => {
  const store = stored();
  await store.hSet(keys.player(dayNum, user), {
    pos: '1',
    tiles: '1',
    light: '0',
  });
  const unexpected = () =>
    assert.fail('Unexpected call to an inactive Journey');
  const denied = {
    startJourney: async () =>
      ({
        journeyId: '',
        receipt: {
          status: 'JOURNEY_RECEIPT_DENIED_DISABLED',
          message: 'disabled',
        },
      } as const),
    appReady: unexpected,
    endJourney: unexpected,
    journeyInteraction: unexpected,
    journeyProgress: unexpected,
  };
  for (const checkpoint of ['walk', 'light', 'result'] as const)
    await recordCheckpoint(
      store,
      denied,
      user,
      { week, dayIdx, checkpoint },
      now
    );
});

test('the reporting route accepts only the four named milestones and an integer cave date', () => {
  for (const value of [
    null,
    [],
    { week, dayIdx },
    { week: '1', dayIdx, checkpoint: 'walk' },
    { week, dayIdx, checkpoint: 'some user content' },
  ])
    assert.equal(isJourneyReport(value), false);
  assert.ok(isJourneyReport({ week, dayIdx, checkpoint: 'entry' }));
});

test('the HTTP adapter rejects malformed payloads and anonymous requests before recording', async () => {
  for (const body of [
    '{',
    'null',
    '{}',
    JSON.stringify({ week, dayIdx, checkpoint: 'custom' }),
  ]) {
    assert.equal(
      (await journey.request('/journey', { method: 'POST', body })).status,
      400
    );
  }
  const response = await runWithContext(
    Context({ ...MOCK_HEADERS, 'devvit-user': undefined }),
    async () =>
      journey.request('/journey', {
        method: 'POST',
        body: JSON.stringify({ week, dayIdx, checkpoint: 'entry' }),
      })
  );
  assert.equal(response.status, 401);
});
