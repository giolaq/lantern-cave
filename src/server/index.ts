import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';
import { journey } from './routes/journey.ts';
import { api } from './routes/api.ts';
import { internal } from './routes/internal.ts';

const app = new Hono();

app.route('/api', api);
app.route('/api', journey);
app.route('/internal', internal);

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
