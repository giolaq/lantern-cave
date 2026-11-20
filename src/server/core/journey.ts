import type { TelemetryClient } from '@devvit/analytics/server/reddit';
import type { JourneyReport } from '../../shared/journey.ts';
import { caveDate } from '../../shared/cave.ts';
import { keys } from './game.ts';
import type { Store } from './store.ts';

type JourneyStore = Pick<Store, 'hGet'> & {
  get(key: string): Promise<string | undefined>;
  set(
    key: string,
    value: string,
    options: { nx?: boolean; expiration: Date }
  ): Promise<string>;
};

type JourneySink = Pick<
  TelemetryClient,
  | 'appReady'
  | 'startJourney'
  | 'journeyProgress'
  | 'journeyInteraction'
  | 'endJourney'
>;

export const recordCheckpoint = async (
  store: JourneyStore,
  sink: JourneySink,
  user: string,
  report: JourneyReport,
  now: number
): Promise<void> => {
  const day = caveDate(now);
  if (day.week !== report.week || day.dayIdx !== report.dayIdx) return;
  const key = keys.journey(day.dayNum, user);
  const expiration = new Date(now + day.msToReset);
  // Claim before calling Reddit. Ambiguous network failures may undercount but
  // retries and simultaneous webviews cannot double-count the same milestone.
  const claim = async (event: string) =>
    (await store.set(`${key}:${event}`, '1', { nx: true, expiration })) ===
    'OK';
  const player = keys.player(day.dayNum, user);
  const event = report.checkpoint;
  if (event === 'entry') {
    if (await claim('entry')) await sink.appReady();
    return;
  }

  if (event === 'walk') {
    if (!(await store.hGet(player, 'pos')) || !(await claim('walk'))) return;
    const { journeyId, receipt } = await sink.startJourney();
    if (
      !journeyId ||
      (receipt.status !== 'JOURNEY_RECEIPT_VALID' &&
        receipt.status !== 'JOURNEY_RECEIPT_DENIED_DUPLICATE')
    )
      return;
    // Tomorrow's return count uses the same population as today's start count.
    await store.set(key, journeyId, {
      expiration: new Date(expiration.getTime() + 86_400_000),
    });
    if (await store.get(keys.journey(day.dayNum - 1, user))) {
      await sink.journeyInteraction({
        journeyId,
        action: 'next_day_return',
        actionDetails: '',
      });
    }
    return;
  }
  const journeyId = await store.get(key);
  if (!journeyId) return;
  if (event === 'light') {
    if (
      Number(await store.hGet(player, 'tiles')) > 0 &&
      (await claim('light'))
    ) {
      await sink.journeyProgress({
        journeyId,
        progress: 0.5,
        action: 'first_light_spent',
      });
    }
    return;
  }
  if ((await store.hGet(player, 'light')) === '0' && (await claim('result'))) {
    await sink.endJourney({ journeyId, complete: true });
  }
};
