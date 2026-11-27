import { Hono } from 'hono';
import { context, redis } from '@devvit/web/server';
import { telemetry } from '@devvit/analytics/server/reddit';
import { isJourneyReport } from '../../shared/journey.ts';
import { recordCheckpoint } from '../core/journey.ts';

export const journey = new Hono().post('/journey', async (c) => {
  const data: unknown = await c.req.json().catch(() => null);
  if (!isJourneyReport(data)) return c.body(null, 400);
  if (!context.userId) return c.body(null, 401);
  try {
    await recordCheckpoint(redis, telemetry, context.userId, data, Date.now());
  } catch {
    // Analytics failures never affect the explorer's session.
    return c.body(null, 503);
  }
  return c.body(null, 204);
});
