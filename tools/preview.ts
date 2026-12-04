// Local preview: serves the built client and runs the real game logic against
// an in-memory store, so the game can be played in a browser without Reddit.
//
//   npm run build && npm run preview            -> http://localhost:5173/game.html
//   npm run preview -- --seed-crowd             -> start with other explorers' trails
//   http://localhost:5173/recap.html             -> the week's map post
//
// Add ?user=name to the URL to play as a different explorer.

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import {
  caveDate,
  idxX,
  idxY,
  regionOf,
  toIdx,
  CAVE_W,
} from '../src/shared/cave.ts';
import {
  GameError,
  caveOf,
  claimShare,
  getRecap,
  getResult,
  getSession,
  getSummary,
  kindleSign,
  leaveLamp,
  markJoined,
  placeSign,
  refillLight,
  rememberAvatar,
  takeSteps,
  shadeRules,
} from '../src/server/core/game.ts';
import { createMemoryStore } from '../src/server/core/store.ts';
import { carveInscription } from '../src/server/core/inscription.ts';
import { wipeWeek } from '../src/server/core/wipe.ts';

const store = createMemoryStore();
// Automated checks walk on fixed clocks; LANTERN_SHADES=off keeps shades from touching them.
if (process.env.LANTERN_SHADES === 'off') shadeRules.enabled = false;
const root = join(import.meta.dirname, '..', 'dist', 'client');
const port = Number(process.env.PORT ?? 5173);
/** Stand-in Snoovatars for the simulated explorers: a small figure in a colour of their own. */
const fakeAvatar = (hue: number): string =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 100"><ellipse cx="30" cy="70" rx="20" ry="24" fill="hsl(${hue} 55% 55%)"/><circle cx="30" cy="30" r="20" fill="#f4f1ea"/><circle cx="23" cy="30" r="3" fill="#ff5a1f"/><circle cx="37" cy="30" r="3" fill="#ff5a1f"/><path d="M30 10 L34 0" stroke="#f4f1ea" stroke-width="3"/><circle cx="35" cy="0" r="3" fill="#f4f1ea"/></svg>`
  );

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json',
};

/** Sends a few simulated explorers wandering, so the map has trails to follow. */
const seedCrowd = async (): Promise<void> => {
  const now = Date.now();
  const date = caveDate(now);
  const cave = await caveOf(store, date.week);
  await carveInscription(store, date.dayNum, {
    text: 'The water on the left is shallow, trust me',
    by: 'deepwalker',
  });
  let rand = 7;
  const next = (): number => (rand = (rand * 48271) % 2147483647) / 2147483647;
  for (let n = 0; n < 6; n++) {
    const player = {
      id: `t2_sim${n}`,
      name: [
        'moss_and_ember',
        'deepwalker',
        'quietgeode',
        'lampwright',
        'stalactight',
        'echo_cartographer',
      ][n] as string,
    };
    // One of them has no Snoovatar, to show the fallback figure.
    await rememberAvatar(
      store,
      player.name,
      n === 3 ? null : fakeAvatar(n * 57)
    );
    let pos = (await getSession(store, player, now)).pos;
    for (let step = 0; step < 90; step++) {
      const options: number[] = [];
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, 1],
        [0, -1],
      ] as const) {
        const x = idxX(pos) + dx;
        const y = idxY(pos) + dy;
        if (x < 0 || y < 0 || x >= CAVE_W) continue;
        const i = toIdx(x, y);
        if (cave.floor[i] === 1 && regionOf(i) <= date.dayIdx) options.push(i);
      }
      if (options.length === 0) break;
      const out = await takeSteps(
        store,
        player,
        [options[Math.floor(next() * options.length)] as number],
        now
      );
      pos = out.pos;
      // Half of them leave a sign somewhere along the way.
      if (n % 2 === 0 && step === 20 + n * 9)
        await placeSign(store, player, (n * 3 + 1) % 8, now).catch(
          () => undefined
        );
    }
  }
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`);
  const referer = req.headers.referer ? new URL(req.headers.referer) : url;
  const name =
    url.searchParams.get('user') ?? referer.searchParams.get('user') ?? 'you';
  const player =
    name === 'anon'
      ? { id: null, name: 'traveller' }
      : { id: `t2_${name}`, name };
  const send = (status: number, body: unknown): void => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  try {
    // Preview only: walk this explorer to the tile next to today's relic.
    if (url.pathname === '/preview/near-relic' && player.id) {
      const date = caveDate(Date.now());
      const cave = await caveOf(store, date.week);
      const from = (await getSession(store, player, Date.now())).pos;
      const prev = new Map<number, number>([[from, from]]);
      const queue = [from];
      for (let head = 0; head < queue.length; head++) {
        const cur = queue[head] as number;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const x = idxX(cur) + dx;
          const y = idxY(cur) + dy;
          if (x < 0 || y < 0 || x >= CAVE_W) continue;
          const n = toIdx(x, y);
          if (cave.floor[n] !== 1 || prev.has(n) || regionOf(n) > date.dayIdx)
            continue;
          prev.set(n, cur);
          queue.push(n);
        }
      }
      const path: number[] = [];
      for (
        let at = cave.relics[date.dayIdx] as number;
        at !== from;
        at = prev.get(at) as number
      )
        path.unshift(at);
      path.pop();
      // A helper lights the way so the explorer keeps their light. Deep water
      // costs 2, so the helper refills between legs of a long route.
      const helper = { id: 't2_pathlighter', name: 'pathlighter' };
      for (let leg = 0; leg < path.length; leg += 20) {
        await refillLight(store, helper, Date.now());
        await takeSteps(store, helper, path.slice(leg, leg + 20), Date.now());
      }
      const out = await takeSteps(
        store,
        { id: player.id, name: player.name },
        path,
        Date.now()
      );
      return send(200, { pos: out.pos, light: out.light });
    }
    if (url.pathname === '/preview/wipe')
      return send(200, await wipeWeek(store, Date.now()));
    if (url.pathname === '/api/summary') {
      const summary = await getSummary(store, player, Date.now());
      if (referer.searchParams.get('post') === 'previous')
        summary.todayUrl = new URL('/splash.html', referer.origin).href;
      return send(200, summary);
    }
    if (url.pathname === '/api/journey') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (url.pathname === '/api/session')
      return send(200, await getSession(store, player, Date.now()));
    if (url.pathname === '/api/recap') {
      const week = Number(
        url.searchParams.get('week') ??
          referer.searchParams.get('week') ??
          caveDate(Date.now()).week
      );
      return send(200, {
        ...(await getRecap(store, week, Date.now())),
        todayUrl: new URL('/splash.html', referer.origin).href,
      });
    }
    if (
      [
        '/api/step',
        '/api/end',
        '/api/sign',
        '/api/kindle',
        '/api/lamp',
        '/api/join',
        '/api/share',
        '/api/refill',
      ].includes(url.pathname)
    ) {
      if (!player.id)
        return send(401, {
          type: 'error',
          message: 'Log in to Reddit to explore the cave.',
        });
      let raw = '';
      for await (const chunk of req) raw += chunk;
      let body: { path?: number[]; phrase?: number; idx?: number };
      try {
        const parsed = raw ? JSON.parse(raw) : {};
        if (
          typeof parsed !== 'object' ||
          parsed === null ||
          Array.isArray(parsed)
        ) {
          return send(400, {
            type: 'error',
            message: 'Request body must be a JSON object',
          });
        }
        body = parsed;
      } catch (error) {
        if (error instanceof SyntaxError) {
          return send(400, {
            type: 'error',
            message: 'Invalid JSON in request body',
          });
        }
        throw error;
      }
      // Validate field types
      if (body.path !== undefined && !Array.isArray(body.path)) {
        return send(400, {
          type: 'error',
          message: 'Field "path" must be an array',
        });
      }
      const who = { id: player.id, name: player.name };
      // Locally everyone counts as a moderator.
      if (url.pathname === '/api/refill')
        return send(200, await refillLight(store, who, Date.now()));
      if (url.pathname === '/api/sign')
        return send(
          200,
          await placeSign(store, who, body.phrase ?? -1, Date.now())
        );
      if (url.pathname === '/api/kindle')
        return send(
          200,
          await kindleSign(store, who, body.idx ?? -1, Date.now())
        );
      if (url.pathname === '/api/lamp')
        return send(200, await leaveLamp(store, who, Date.now()));
      if (url.pathname === '/api/share') {
        const text = await claimShare(store, who, Date.now());
        console.log(`[preview] comment by u/${who.name}: ${text}`);
        return send(200, { type: 'share', text });
      }
      if (url.pathname === '/api/end')
        return send(200, {
          ...(await getResult(store, who, Date.now())),
          subreddit: 'lantern_preview',
        });
      if (url.pathname === '/api/join') {
        await markJoined(store, who.id);
        console.log(`[preview] u/${who.name} joined the subreddit`);
        return send(200, { type: 'join' });
      }
      return send(
        200,
        await takeSteps(store, who, body.path ?? [], Date.now())
      );
    }

    if (url.pathname === '/preview/navigation.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      res.end(
        await readFile(join(import.meta.dirname, 'preview-navigation.js'))
      );
      return;
    }

    const file = normalize(url.pathname === '/' ? '/game.html' : url.pathname);
    const target = join(root, file);
    if (!target.startsWith(root)) throw new Error('outside root');
    const data = await readFile(target);
    res.writeHead(200, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
    });
    if (file === '/splash.html' || file === '/recap.html') {
      const html = data
        .toString()
        .replace(
          '</head>',
          '<script src="/preview/navigation.js"></script></head>'
        );
      res.end(html);
    } else {
      res.end(data);
    }
  } catch (error) {
    if (error instanceof GameError)
      return send(400, { type: 'error', message: error.message });
    res.writeHead(404);
    res.end('Not found');
  }
});

if (process.argv.includes('--seed-crowd')) await seedCrowd();
server.listen(port, () => {
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  console.log(`Lantern preview: http://localhost:${actualPort}/game.html`);
});
