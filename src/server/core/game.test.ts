import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAVE_W,
  REGION_COUNT,
  REGION_H,
  WATER_COST,
  caveDate,
  generateCave,
  idxX,
  idxY,
  isAdjacent,
  regionOf,
  toIdx,
} from '../../shared/cave.ts';
import { deedsFor, rankFor } from '../../shared/lore.ts';
import {
  THEMES,
  THEME_ORDER,
  regionInfo,
  themeFor,
} from '../../shared/themes.ts';
import {
  BASE_LIGHT,
  DEED_SCORE,
  FLASK_LIGHT,
  GameError,
  KINDLE_LIGHT,
  KINDLE_SCORE,
  QUIET_LIGHT,
  RELIC_SCORE,
  avatarKnown,
  caveOf,
  claimFlair,
  claimShare,
  getRecap,
  getResult,
  getSession,
  getSummary,
  kindleSign,
  postTitle,
  placeSign,
  recapTitle,
  refillLight,
  rememberAvatar,
  takeSteps,
  shadeRules,
} from './game.ts';
import { createMemoryStore } from './store.ts';

// These tests check other rules; shade hits are tested in shades.test.ts.
shadeRules.enabled = false;

const DAY = 86_400_000;
// Monday 9 Nov 2026, 12:00 UTC.
const MONDAY = Date.UTC(2026, 10, 9, 12);
const ada = { id: 't2_ada', name: 'ada' };
const bo = { id: 't2_bo', name: 'bo' };

/** Shortest walk between two floor tiles, staying inside the open regions. */
const route = (
  { floor }: { floor: Uint8Array },
  from: number,
  to: number,
  maxRegion: number
): number[] => {
  const prev = new Map<number, number>([[from, from]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head] as number;
    if (cur === to) break;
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
      if (floor[n] !== 1 || prev.has(n) || regionOf(n) > maxRegion) continue;
      prev.set(n, cur);
      queue.push(n);
    }
  }
  if (!prev.has(to)) return [];
  const path: number[] = [];
  for (let at = to; at !== from; at = prev.get(at) as number) path.unshift(at);
  return path;
};

test('caves are deterministic and every region is fully connected', () => {
  for (const seed of [
    'a',
    'b',
    'lantern-expedition-2966',
    'lantern-expedition-2967',
  ]) {
    const one = generateCave(seed);
    const two = generateCave(seed);
    assert.deepEqual(one.floor, two.floor);
    assert.equal(one.entries.length, REGION_COUNT);

    // Flood the whole cave from the first entry: every floor tile must be reachable.
    const reached = new Set<number>([one.entries[0] as number]);
    const queue = [...reached];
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
        if (x < 0 || y < 0 || x >= CAVE_W || y >= REGION_H * REGION_COUNT)
          continue;
        const n = toIdx(x, y);
        if (one.floor[n] === 1 && !reached.has(n)) {
          reached.add(n);
          queue.push(n);
        }
      }
    }
    const floorTotal = one.floor.reduce((a, b) => a + b, 0);
    assert.equal(reached.size, floorTotal);
    assert.equal(
      one.floorCounts.reduce((a, b) => a + b, 0),
      floorTotal
    );

    for (let r = 0; r < REGION_COUNT; r++) {
      assert.equal(regionOf(one.entries[r] as number), r);
      assert.equal(regionOf(one.relics[r] as number), r);
      assert.equal(one.floor[one.relics[r] as number], 1);
      assert.notEqual(one.relics[r], one.entries[r]);
      for (const f of one.flasks[r] as number[]) assert.equal(one.floor[f], 1);
    }
  }
});

test('a result carries the UTC deadline for its own descent', async () => {
  const store = createMemoryStore();
  const monday = Date.UTC(2026, 10, 23);
  const sundayResult = await getResult(store, ada, monday - 1);
  const mondayResult = await getResult(store, ada, monday);
  assert.equal(sundayResult.resetsAt, monday);
  assert.equal(sundayResult.tomorrowRegion, null);
  assert.equal(mondayResult.resetsAt, monday + DAY);
  assert.ok(mondayResult.tomorrowRegion);
});

test('the calendar starts expeditions on Monday UTC', () => {
  const monday = caveDate(MONDAY);
  assert.equal(monday.dayIdx, 0);
  assert.equal(caveDate(MONDAY + 6 * DAY).dayIdx, 6);
  assert.equal(caveDate(MONDAY + 6 * DAY).week, monday.week);
  assert.equal(caveDate(MONDAY + 7 * DAY).week, monday.week + 1);
  assert.equal(monday.msToReset, DAY / 2);
});

test('walks with no accepted steps leave an untouched descent unstarted', async () => {
  const store = createMemoryStore();
  const session = await getSession(store, ada, MONDAY);
  for (const path of [[], [-1], [session.pos]]) {
    const step = await takeSteps(store, ada, path, MONDAY);
    assert.equal(step.pos, session.pos);
    assert.equal(step.light, session.light);
    assert.deepEqual(step.events, []);
    assert.deepEqual(step.trodNew, []);
    assert.deepEqual(await getSession(store, ada, MONDAY), session);
    await assert.rejects(claimShare(store, ada, MONDAY), /Light a tile first/);
  }
});

test('light only burns in the dark', async () => {
  const store = createMemoryStore();
  const cave = await caveOf(store, caveDate(MONDAY).week);
  const session = await getSession(store, ada, MONDAY);
  assert.equal(session.light, QUIET_LIGHT);
  assert.equal(session.firstVisit, true);
  assert.equal(session.pos, cave.entries[0]);

  const path = route(cave, session.pos, cave.relics[0] as number, 0).slice(
    0,
    5
  );
  const out = await takeSteps(store, ada, path, MONDAY);
  const flasks = out.events.filter((e) => e.type === 'flask').length;
  assert.equal(out.trodNew.length, 5);
  const darkCost = path.reduce(
    (cost, tile) => cost + (cave.water.has(tile) ? WATER_COST : 1),
    0
  );
  assert.equal(out.light, QUIET_LIGHT - darkCost + flasks * FLASK_LIGHT);
  assert.equal(out.pos, path[4]);

  // Walking back over the same tiles is free.
  const back = [...path].reverse().slice(1);
  const again = await takeSteps(store, ada, back, MONDAY);
  assert.equal(again.light, out.light);
  assert.equal(again.trodNew.length, 0);

  // A second explorer walks ada's trail for free too.
  const other = await takeSteps(store, bo, path, MONDAY);
  assert.equal(other.trodNew.length, 0);
  assert.equal(other.pos, path[4]);
  const boFlasks = other.events.filter((e) => e.type === 'flask').length;
  assert.equal(other.light, QUIET_LIGHT + boFlasks * FLASK_LIGHT);
});

test('a sign and a free walk leave the first dark lesson available on reload', async () => {
  const store = createMemoryStore();
  const initial = await getSession(store, ada, MONDAY);
  const both = { dark: true, trail: true };
  assert.deepEqual(initial.walkLessons, both);
  await placeSign(store, ada, 0, MONDAY);
  assert.deepEqual((await getSession(store, ada, MONDAY)).walkLessons, both);
  await takeSteps(store, ada, [-1], MONDAY);
  assert.deepEqual((await getSession(store, ada, MONDAY)).walkLessons, both);

  const cave = await caveOf(store, initial.week);
  const relic = cave.relics[0];
  assert.ok(relic !== undefined);
  const [one, two] = route(cave, initial.pos, relic, 0);
  assert.ok(one !== undefined && two !== undefined);
  await takeSteps(store, bo, [one], MONDAY);
  assert.deepEqual((await getSession(store, bo, MONDAY)).walkLessons, {
    dark: false,
    trail: true,
  });
  await takeSteps(store, ada, [one], MONDAY);
  const resumed = await getSession(store, ada, MONDAY);
  assert.equal(resumed.firstVisit, false);
  assert.deepEqual(resumed.walkLessons, { dark: true, trail: false });
  await takeSteps(store, ada, [two], MONDAY);
  assert.deepEqual((await getSession(store, ada, MONDAY + DAY)).walkLessons, {
    dark: false,
    trail: false,
  });
});

test('accounts with historical lit tiles and anonymous readers skip the opening lessons', async () => {
  const store = createMemoryStore();
  await store.hSet('life:t2_ada', { tiles: '14' });
  for (const player of [ada, { id: null, name: 'guest' }]) {
    assert.deepEqual((await getSession(store, player, MONDAY)).walkLessons, {
      dark: false,
      trail: false,
    });
  }
});

test('illegal steps are refused', async () => {
  const store = createMemoryStore();
  const cave = await caveOf(store, caveDate(MONDAY).week);
  const start = cave.entries[0] as number;

  const teleport = await takeSteps(
    store,
    ada,
    [cave.relics[0] as number],
    MONDAY
  );
  assert.equal(teleport.stopped, true);
  assert.equal(teleport.pos, start);

  const rock = cave.floor.findIndex(
    (v, i) => v === 0 && Math.abs(i - start) === 1
  );
  if (rock >= 0) {
    const intoRock = await takeSteps(store, ada, [rock], MONDAY);
    assert.equal(intoRock.stopped, true);
  }

  // Tomorrow's region is closed today, even with a valid route to it.
  const tomorrow = route(cave, start, cave.entries[1] as number, 1);
  const out = await takeSteps(store, ada, tomorrow, MONDAY);
  assert.equal(regionOf(out.pos), 0);
  const session = await getSession(store, ada, MONDAY);
  for (const i of [...session.tiles.floor, ...session.tiles.wall])
    assert.equal(regionOf(i), 0);
});

test('the walk stops when the lantern is empty', async () => {
  const store = createMemoryStore();
  const cave = await caveOf(store, caveDate(MONDAY).week);
  // Walk every tile of the region in one long tour until light runs out.
  let pos = cave.entries[0] as number;
  let light = QUIET_LIGHT;
  const targets = [...cave.floor.keys()].filter(
    (i) => cave.floor[i] === 1 && regionOf(i) === 0
  );
  for (const t of targets) {
    if (t === pos) continue;
    const out = await takeSteps(store, ada, route(cave, pos, t, 0), MONDAY);
    pos = out.pos;
    light = out.light;
    assert.ok(light >= 0);
    if (out.stopped) break;
  }
  // Deep water costs 2, so the last light can be stranded before a dark water tile.
  assert.ok(light < WATER_COST);
  const result = await getResult(store, ada, MONDAY);
  assert.ok(result.tilesToday >= QUIET_LIGHT / WATER_COST);
  assert.equal(result.rank, 1);
  assert.equal(result.streak, 1);
});

test('finding the relic scores once and streaks carry over days', async () => {
  const store = createMemoryStore();
  const cave = await caveOf(store, caveDate(MONDAY).week);
  const toRelic = route(
    cave,
    cave.entries[0] as number,
    cave.relics[0] as number,
    0
  );
  // Pad the region with other explorers so the route is free for ada.
  for (let n = 0; n < 12; n++) {
    const helper = { id: `t2_h${n}`, name: `helper${n}` };
    await takeSteps(store, helper, toRelic, MONDAY);
  }
  const out = await takeSteps(store, ada, toRelic, MONDAY);
  assert.equal(out.pos, cave.relics[0]);
  assert.equal(out.events.filter((e) => e.type === 'relic').length, 1);
  // With the relic found, the flame turns to its echo.
  assert.notEqual(out.hint.dir, null);
  const twice = await takeSteps(
    store,
    ada,
    [toRelic[toRelic.length - 2] as number, cave.relics[0] as number],
    MONDAY
  );
  assert.equal(twice.events.filter((e) => e.type === 'relic').length, 0);

  // With 10+ explorers yesterday, today's lantern is the normal size.
  const tuesday = await getSession(store, ada, MONDAY + DAY);
  assert.equal(tuesday.maxLight, BASE_LIGHT);
  assert.equal(tuesday.pos, cave.entries[1]);
  assert.equal(tuesday.streak, 1);
  const takeFirstStep = async (time: number) => {
    const session = await getSession(store, ada, time);
    const neighbor = session.tiles.floor.find((tile) =>
      isAdjacent(session.pos, tile)
    );
    assert.ok(neighbor !== undefined);
    await takeSteps(store, ada, [neighbor], time);
  };
  await takeFirstStep(MONDAY + DAY);
  assert.equal((await getResult(store, ada, MONDAY + DAY)).streak, 2);
  // Skip two days and the streak resets, even with the week's shield.
  await takeFirstStep(MONDAY + 4 * DAY);
  assert.equal((await getResult(store, ada, MONDAY + 4 * DAY)).streak, 1);
});

test('signs are left once a day and kindling rewards both explorers', async () => {
  const store = createMemoryStore();
  const cave = await caveOf(store, caveDate(MONDAY).week);
  const path = route(
    cave,
    cave.entries[0] as number,
    cave.relics[0] as number,
    0
  ).slice(0, 6);
  await takeSteps(store, ada, path, MONDAY);
  const spot = path[5] as number;

  await assert.rejects(placeSign(store, ada, 99, MONDAY), GameError);
  const placed = await placeSign(store, ada, 2, MONDAY);
  assert.equal(placed.sign.idx, spot);
  assert.equal(placed.sign.mine, true);
  await assert.rejects(placeSign(store, ada, 1, MONDAY), GameError);
  assert.equal((await getSession(store, ada, MONDAY)).canSign, false);
  await assert.rejects(kindleSign(store, ada, spot, MONDAY), GameError);

  // Bo can see the sign from the entrance trail but has to walk up to it.
  await assert.rejects(kindleSign(store, bo, spot, MONDAY), GameError);
  const walked = await takeSteps(store, bo, path, MONDAY);
  assert.equal(walked.trailBy, 'ada');
  const seen = walked.signs.find((v) => v.idx === spot);
  assert.deepEqual(seen, {
    idx: spot,
    phrase: 2,
    by: 'ada',
    kindles: 0,
    mine: false,
    kindled: false,
  });
  // Another sign cannot go on the same tile.
  await assert.rejects(placeSign(store, bo, 0, MONDAY), GameError);

  const before = (await getResult(store, ada, MONDAY)).score;
  const kindled = await kindleSign(store, bo, spot, MONDAY);
  assert.equal(kindled.kindles, 1);
  assert.equal(kindled.light, walked.light + KINDLE_LIGHT);
  await assert.rejects(kindleSign(store, bo, spot, MONDAY), GameError);
  assert.equal(
    (await getResult(store, ada, MONDAY)).score,
    before + KINDLE_SCORE
  );
  const again = await getSession(store, bo, MONDAY);
  assert.equal(again.signs.find((v) => v.idx === spot)?.kindled, true);
  // Ada is standing by her sign, so bo sees her lantern.
  assert.deepEqual(again.others, [{ name: 'ada', pos: spot, avatar: null }]);
  await rememberAvatar(store, 'ada', 'https://i.redd.it/snoovatar/ada.png');
  assert.equal(
    (await getSession(store, bo, MONDAY)).others[0]?.avatar,
    'https://i.redd.it/snoovatar/ada.png'
  );
  assert.equal(await avatarKnown(store, 'bo'), false);
  await rememberAvatar(store, 'bo', null);
  assert.equal(await avatarKnown(store, 'bo'), true);
});

test('returning explorers see weekly thanks only for their own signs', async () => {
  const store = createMemoryStore();
  const reader = { id: 't2_reader', name: 'reader' };
  const guest = { id: null, name: 'ada' };
  const mondaySign = await placeSign(store, ada, 1, MONDAY);
  assert.equal((await getSummary(store, ada, MONDAY)).signKindles, 0);
  await kindleSign(store, bo, mondaySign.sign.idx, MONDAY);
  await kindleSign(store, reader, mondaySign.sign.idx, MONDAY);
  const tuesday = MONDAY + DAY;
  const tuesdaySign = await placeSign(store, ada, 2, tuesday);
  await kindleSign(store, bo, tuesdaySign.sign.idx, tuesday);
  const shareBefore = (await getResult(store, ada, tuesday)).shareText;
  for (let visit = 0; visit < 2; visit++)
    assert.equal((await getSummary(store, ada, tuesday)).signKindles, 3);
  assert.equal((await getSummary(store, bo, tuesday)).signKindles, 0);
  assert.equal((await getSummary(store, guest, tuesday)).signKindles, 0);
  assert.equal((await getResult(store, ada, tuesday)).shareText, shareBefore);
  assert.equal((await getSummary(store, ada, MONDAY + 7 * DAY)).signKindles, 0);
});

test('deeds pay out once and feed the rank', async () => {
  const store = createMemoryStore();
  const date = caveDate(MONDAY);
  const cave = await caveOf(store, date.week);
  const deeds = deedsFor(date.dayNum, false);
  assert.equal(deeds.length, 3);
  assert.equal(new Set(deeds).size, 3);
  assert.equal(deeds[0], 'relic');
  for (let day = 0; day < 40; day++) {
    const last = deedsFor(day, true);
    assert.equal(new Set(last).size, 3);
    assert.ok(!last.includes('depth'));
  }

  const toRelic = route(
    cave,
    cave.entries[0] as number,
    cave.relics[0] as number,
    0
  );
  for (let n = 0; n < 3; n++)
    await takeSteps(
      store,
      { id: `t2_h${n}`, name: `helper${n}` },
      toRelic,
      MONDAY
    );
  const out = await takeSteps(store, ada, toRelic, MONDAY);
  const relicDeed = out.events.filter(
    (e) => e.type === 'deed' && e.id === 'relic'
  );
  assert.equal(relicDeed.length, 1);
  assert.equal(out.deeds.find((d) => d.id === 'relic')?.done, true);

  const result = await getResult(store, ada, MONDAY);
  const doneDeeds = result.deeds.filter((d) => d.done).length;
  // The route was already lit, so ada's score is the relic plus her deeds.
  assert.equal(result.score, RELIC_SCORE + doneDeeds * DEED_SCORE);
  assert.equal(result.title.title, 'Wanderer');
  assert.equal(result.title.tiles, 0);

  // Stepping back and forth never pays a deed twice.
  const back = toRelic[toRelic.length - 2] as number;
  const twice = await takeSteps(
    store,
    ada,
    [back, cave.relics[0] as number],
    MONDAY
  );
  assert.equal(twice.events.filter((e) => e.type === 'deed').length, 0);

  assert.equal(rankFor(39).title, 'Wanderer');
  assert.equal(rankFor(40).title, 'Torchbearer');
  assert.equal(rankFor(40).nextAt, 120);
  assert.equal(rankFor(99999).nextTitle, null);
});

test('lifetime tiles count across days and a result is shared once', async () => {
  const store = createMemoryStore();
  const cave = await caveOf(store, caveDate(MONDAY).week);
  await assert.rejects(claimShare(store, ada, MONDAY), GameError);
  const path = route(
    cave,
    cave.entries[0] as number,
    cave.relics[0] as number,
    0
  ).slice(0, 8);
  await takeSteps(store, ada, path, MONDAY);
  const text = await claimShare(store, ada, MONDAY);
  assert.match(
    text,
    new RegExp(
      `Day 1 · ${regionInfo(themeFor(caveDate(MONDAY).dayNum), 0).name}`
    )
  );
  assert.match(text, /8 tiles lit/);
  // A bar of ten cells, never the route itself.
  assert.match(text, /^[🟨⬛]{10} 8 tiles lit/mu);
  assert.doesNotMatch(text, /\d{3,}/);
  await assert.rejects(claimShare(store, ada, MONDAY), GameError);
  assert.equal((await getResult(store, ada, MONDAY)).shared, true);

  const next = route(
    cave,
    cave.entries[1] as number,
    cave.relics[1] as number,
    1
  ).slice(0, 4);
  await takeSteps(store, ada, next, MONDAY + DAY);
  assert.equal((await getResult(store, ada, MONDAY + DAY)).title.tiles, 12);
  assert.equal((await getResult(store, ada, MONDAY + DAY)).shared, false);

  const summary = await getSummary(store, ada, MONDAY + DAY);
  assert.equal(summary.rankTitle, 'Wanderer');
  assert.equal(
    (await getSummary(store, { id: null, name: 'traveller' }, MONDAY))
      .rankTitle,
    null
  );

  assert.equal(await claimFlair(store, ada.id, 'Wanderer'), true);
  assert.equal(await claimFlair(store, ada.id, 'Wanderer'), false);
  assert.equal(await claimFlair(store, ada.id, 'Torchbearer'), true);
});

test('viewing progress and posting a snapshot still allow further exploration', async () => {
  const store = createMemoryStore();
  const cave = await caveOf(store, caveDate(MONDAY).week);
  const path = route(
    cave,
    cave.entries[0] as number,
    cave.relics[0] as number,
    0
  );

  assert.equal((await getResult(store, ada, MONDAY)).started, false);
  await takeSteps(store, ada, path.slice(0, 1), MONDAY);
  const before = await getResult(store, ada, MONDAY);
  const snapshot = await claimShare(store, ada, MONDAY);
  assert.equal(before.started, true);
  assert.equal(snapshot, before.shareText);
  await takeSteps(store, ada, path.slice(1, 3), MONDAY);
  const after = await getResult(store, ada, MONDAY);

  assert.equal(after.tilesToday, before.tilesToday + 2);
  assert.match(snapshot, /1 tile lit/);
  assert.match(after.shareText, /3 tiles lit/);
  assert.equal(after.shared, true);
  await assert.rejects(claimShare(store, ada, MONDAY), GameError);
});

test('a refill tops the lantern up without moving the explorer or touching score', async () => {
  const store = createMemoryStore();
  const cave = await caveOf(store, caveDate(MONDAY).week);
  const path = route(
    cave,
    cave.entries[0] as number,
    cave.relics[0] as number,
    0
  ).slice(0, 6);
  const walked = await takeSteps(store, ada, path, MONDAY);
  await getResult(store, ada, MONDAY);
  const before = await getResult(store, ada, MONDAY);

  const out = await refillLight(store, ada, MONDAY);
  assert.equal(out.light, QUIET_LIGHT);
  const session = await getSession(store, ada, MONDAY);
  assert.equal(session.light, QUIET_LIGHT);
  assert.equal(session.pos, walked.pos);
  assert.equal(session.done, false);
  assert.equal((await getResult(store, ada, MONDAY)).score, before.score);
  // Walking on still burns the refilled light.
  const more = route(cave, walked.pos, cave.relics[0] as number, 0).slice(0, 2);
  const next = await takeSteps(store, ada, more, MONDAY);
  const flasks = next.events.filter((e) => e.type === 'flask').length;
  const darkCost = next.trodNew.reduce(
    (cost, tile) => cost + (cave.water.has(tile) ? WATER_COST : 1),
    0
  );
  assert.equal(next.light, QUIET_LIGHT - darkCost + flasks * FLASK_LIGHT);
});

test('each day has one theme for everyone, and all three come up', async () => {
  const seen = new Set<string>();
  let repeats = 0;
  for (let day = 20000; day < 20090; day++) {
    const theme = themeFor(day);
    assert.equal(theme, themeFor(day));
    assert.ok(THEME_ORDER.includes(theme));
    seen.add(theme);
    if (theme === themeFor(day + 1)) repeats++;
  }
  assert.equal(seen.size, 3);
  // Random-looking: not a fixed rotation, and not stuck on one theme.
  assert.ok(repeats > 5 && repeats < 60);
  for (const id of THEME_ORDER)
    assert.equal(THEMES[id].regions.length, REGION_COUNT);

  const store = createMemoryStore();
  const theme = themeFor(caveDate(MONDAY).dayNum);
  assert.equal((await getSession(store, ada, MONDAY)).theme, theme);
  const summary = await getSummary(store, ada, MONDAY);
  assert.equal(summary.theme, theme);
  assert.equal(summary.regionName, regionInfo(theme, 0).name);
  assert.equal(
    postTitle(MONDAY),
    `Lantern · Day 1: ${regionInfo(theme, 0).name}`
  );
  await takeSteps(store, ada, [], MONDAY);
  const result = await getResult(store, ada, MONDAY);
  assert.equal(result.todayRegion, regionInfo(theme, 0).name);
  assert.equal(
    result.tomorrowRegion,
    regionInfo(themeFor(caveDate(MONDAY).dayNum + 1), 1).name
  );
});

test('the recap shows only walked tiles while the week runs, and the whole cave after', async () => {
  const store = createMemoryStore();
  const date = caveDate(MONDAY);
  const cave = await caveOf(store, date.week);
  await assert.rejects(getRecap(store, date.week + 1, MONDAY), GameError);

  const toRelic = route(
    cave,
    cave.entries[0] as number,
    cave.relics[0] as number,
    0
  );
  await takeSteps(store, ada, toRelic.slice(0, 5), MONDAY);
  const early = await getRecap(store, date.week, MONDAY);
  assert.equal(early.final, false);
  assert.equal(early.open, 1);
  assert.equal(early.trod.length, 5);
  assert.deepEqual(early.unwalked, []);
  // Nobody has reached the relic, so its tile stays secret.
  assert.deepEqual(early.relics, []);
  assert.equal(early.regions[0]?.relicBy, null);
  assert.deepEqual(early.cartographers, [
    { name: 'ada', tiles: 5, avatar: null },
  ]);

  await rememberAvatar(store, 'bo', 'https://i.redd.it/snoovatar/bo.png');
  await takeSteps(store, bo, toRelic, MONDAY);
  const found = await getRecap(store, date.week, MONDAY);
  assert.equal(found.regions[0]?.relicBy, 'bo');
  assert.equal(
    found.regions[0]?.relicByAvatar,
    'https://i.redd.it/snoovatar/bo.png'
  );
  // Today's relic stays hidden on the map until the day ends, even once found.
  assert.deepEqual(found.relics, []);
  assert.equal(found.explorers, 2);
  assert.equal(found.leaders[0]?.name, 'bo');
  assert.match(recapTitle(date.week, MONDAY), /so far/);

  const tuesday = MONDAY + DAY;
  await store.hSet(`w:${date.week}:relics`, { '1': 'ada' });
  const nextDay = await getRecap(store, date.week, tuesday);
  assert.equal(nextDay.open, 2);
  assert.equal(nextDay.regions[1]?.relicBy, 'ada');
  assert.deepEqual(nextDay.relics, [cave.relics[0]]);

  const later = MONDAY + 7 * DAY;
  const closed = await getRecap(store, date.week, later);
  assert.equal(closed.final, true);
  assert.equal(closed.open, REGION_COUNT);
  assert.equal(closed.regions.length, REGION_COUNT);
  assert.equal(closed.relics.length, REGION_COUNT);
  assert.equal(closed.trod.length + closed.unwalked.length, closed.total);
  assert.doesNotMatch(recapTitle(date.week, later), /so far/);
});
