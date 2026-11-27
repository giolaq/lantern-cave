export type JourneyCheckpoint = 'entry' | 'walk' | 'light' | 'result';

export type JourneyReport = {
  checkpoint: JourneyCheckpoint;
  week: number;
  dayIdx: number;
};

export const isJourneyReport = (value: unknown): value is JourneyReport =>
  typeof value === 'object' &&
  value !== null &&
  'checkpoint' in value &&
  (value.checkpoint === 'entry' ||
    value.checkpoint === 'walk' ||
    value.checkpoint === 'light' ||
    value.checkpoint === 'result') &&
  'week' in value &&
  Number.isSafeInteger(value.week) &&
  'dayIdx' in value &&
  Number.isSafeInteger(value.dayIdx);
