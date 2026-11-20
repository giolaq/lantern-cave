import type { ResultResponse, SessionResponse } from '../shared/api.ts';
import { caveDate } from '../shared/cave.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** A post left open overnight can receive a new day's result for an older map. */
export const resultOpeningFor = (
  result: Pick<ResultResponse, 'resetsAt' | 'todayRegion' | 'tomorrowRegion'>,
  session: Pick<SessionResponse, 'week' | 'dayIdx'>
) => {
  const day = caveDate(result.resetsAt - 1);
  if (day.week !== session.week || day.dayIdx !== session.dayIdx) {
    return {
      deadline: result.resetsAt - DAY,
      region: day.dayIdx === 0 ? null : result.todayRegion,
    };
  }
  return { deadline: result.resetsAt, region: result.tomorrowRegion };
};

/** The next update is the first time either the label or the available action changes. */
export const nextOpening = (region: string | null, remaining: number) => {
  if (remaining <= 0) {
    const text =
      remaining <= -DAY
        ? 'Today’s lantern is ready.'
        : region
        ? `${region} is open.`
        : 'A new weekly cave is open.';
    return { text, delay: 0 };
  }

  const minutes = Math.ceil(remaining / MINUTE);
  const hours = Math.floor(minutes / 60);
  const wait =
    minutes === 1
      ? 'within a minute'
      : hours > 0
      ? `in ${hours}h ${String(minutes % 60).padStart(2, '0')}m`
      : `in ${minutes}m`;
  return {
    text: region
      ? `${region} opens ${wait}.`
      : `A new weekly cave opens ${wait}.`,
    delay: remaining % MINUTE || MINUTE,
  };
};
