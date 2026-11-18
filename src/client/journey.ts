import type { JourneyCheckpoint, JourneyReport } from '../shared/journey.ts';
import type { SessionResponse } from '../shared/api.ts';

const reported = new Set<JourneyCheckpoint>();
let pending = Promise.resolve();

// Keep requests ordered without putting analytics on the gameplay request path.
export const reportCheckpoint = (
  session: Pick<SessionResponse, 'loggedIn' | 'week' | 'dayIdx'> | null,
  checkpoint: JourneyCheckpoint
): void => {
  if (!session?.loggedIn || reported.has(checkpoint)) return;
  reported.add(checkpoint);
  const report: JourneyReport = {
    checkpoint,
    week: session.week,
    dayIdx: session.dayIdx,
  };
  pending = pending
    .then(async () => {
      await fetch('/api/journey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(report),
        signal: AbortSignal.timeout(5000),
      });
    })
    .catch(() => {
      /* Optional telemetry may be unavailable. */
    });
};
