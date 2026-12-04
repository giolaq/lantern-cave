import type {
  AwayReport,
  ErrorResponse,
  GameEvent,
  Hint,
  JoinResponse,
  KindleResponse,
  LampResponse,
  LampView,
  RefillResponse,
  OtherView,
  RelicView,
  ResultResponse,
  SessionResponse,
  ShareResponse,
  SignResponse,
  SignView,
  StepResponse,
  SummaryResponse,
  Tiles,
} from '../shared/api.ts';
import {
  CAVE_H,
  CAVE_W,
  REGION_COUNT,
  REGION_H,
  idxX,
  idxY,
  regionOf,
  toIdx,
} from '../shared/cave.ts';
import {
  THEMES,
  THEME_ORDER,
  type ThemeId,
  regionInfo,
} from '../shared/themes.ts';
import { DEED_LABELS, type DeedView, SIGN_PHRASES } from '../shared/lore.ts';
import { navigateTo } from '@devvit/web/client';
import { nextOpening, resultOpeningFor } from './result-countdown.ts';
import { sessionLoader } from './session-loader.ts';
import { createWalkHints } from './walk-hints.ts';
import { isMuted, setMuted, setSoundTheme, sfx, unlockSound } from './sound.ts';
import { STEP_MS, previewWalk, walkPose } from '../shared/walk.ts';
import { type ShadeRoute, shadePose } from '../shared/shades.ts';
import { adviceText, lowLightAdvice } from '../shared/advice.ts';
import { reportCheckpoint } from './journey.ts';

// ---- Elements ---------------------------------------------------------------

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
};

const canvas = el<HTMLCanvasElement>('cave');
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
const regionEl = el('region');
const dayEl = el('day');
const lightEl = el('light');
const lightLabelEl = el('light-label');
const lightNumEl = el('light-num');
const lightFillEl = el('light-fill');
const tipEl = el('tip');
const retryBtn = el<HTMLButtonElement>('retry-btn');
const toastEl = el('toast');
const endBtn = el<HTMLButtonElement>('end-btn');
const signBtn = el<HTMLButtonElement>('sign-btn');
const lampBtn = el<HTMLButtonElement>('lamp-btn');
const veilEl = el<HTMLDialogElement>('veil');
const deedsEl = el<HTMLButtonElement>('deeds');
const deedListEl = el('deed-list');
const signCardEl = el('sign-card');
const kindleBtn = el<HTMLButtonElement>('kindle-btn');
const nextSignBtn = el<HTMLButtonElement>('next-sign');
const signSheetEl = el<HTMLDialogElement>('sign-sheet');
const shareBtn = el<HTMLButtonElement>('share-btn');
const joinBtn = el<HTMLButtonElement>('join-btn');
const helpEl = el<HTMLDialogElement>('help');
const awayEl = el<HTMLDialogElement>('away');
const helpClose = el<HTMLButtonElement>('help-close');

// ---- State ------------------------------------------------------------------

/** Shades in the open regions, and how far the server's clock is ahead of this one. */
let shades: ShadeRoute[] = [];
let clockSkew = 0;
const WALL = 0;
const FLOOR = 1;

const kind = new Map<number, number>();
const seenAt = new Map<number, number>();
const trod = new Set<number>();
const fresh = new Set<number>();
const mine = new Set<number>();
const flasks = new Set<number>();
const water = new Set<number>();
/** Light other explorers left on tiles, waiting to be picked up. */
const lamps = new Map<number, LampView>();
let canLamp = false;
const relics = new Map<number, RelicView>();
const signs = new Map<number, SignView>();
let others: OtherView[] = [];

/** Snoovatar images, loaded once each. Missing or broken ones fall back to the hooded figure. */
const avatarImages = new Map<string, HTMLImageElement | null>();
const avatarImage = (url: string | null): HTMLImageElement | null => {
  if (!url) return null;
  const known = avatarImages.get(url);
  if (known !== undefined)
    return known && known.complete && known.naturalWidth > 0 ? known : null;
  const img = new Image();
  img.decoding = 'async';
  img.onerror = () => avatarImages.set(url, null);
  img.src = url;
  avatarImages.set(url, img);
  return null;
};
let deeds: DeedView[] = [];

let session: SessionResponse | null = null;
let theme: ThemeId = 'cave';
let pos = 0;
let light = 0;
let maxLight = 1;
let hint: Hint = { dir: null, near: false };
let busy = false;
let burnedToday = false;
let walkHint = createWalkHints({ dark: false, trail: false });
let canSign = false;
let trailBy: string | null = null;
let tipOverride: string | null = null;

// Where the lantern is drawn, in tile units. Eases towards the walk.
let drawX = 0;
let drawY = 0;
let camX = 0;
let camY = 0;
let walk: { path: number[]; from: number; startedAt: number } | null = null;
let hover: ({ target: number } & ReturnType<typeof previewWalk>) | null = null;

// Isometric diamond width and height, wall height, and how far the view sits below centre.
let tw = 64;
let th = 32;
let wh = 34;
let offY = 0;
let facing = 1;
let viewW = 0;
let viewH = 0;
// Screen x the explorer is centred on. On a folding phone it is the middle of the first screen.
let centerX = 0;
// Pinch or wheel zoom, and how far the player has dragged the view away from the explorer.
let zoom = 1;
let panX = 0;
let panY = 0;

// ---- Server -----------------------------------------------------------------

const call = async <T>(path: string, body?: unknown): Promise<T> => {
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = (await res.json()) as T | ErrorResponse;
  if (!res.ok || (data as ErrorResponse).type === 'error') {
    throw new Error((data as ErrorResponse).message ?? 'Something went wrong.');
  }
  return data as T;
};

const absorbTiles = (tiles: Tiles, now: number): void => {
  for (const i of tiles.floor) {
    if (!kind.has(i)) seenAt.set(i, now);
    kind.set(i, FLOOR);
  }
  for (const i of tiles.wall) {
    if (!kind.has(i)) seenAt.set(i, now);
    kind.set(i, WALL);
  }
  for (const i of tiles.water) water.add(i);
};

// ---- Effects ----------------------------------------------------------------

type Spark = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  born: number;
  life: number;
  color: readonly number[];
  size: number;
};
type Ring = {
  x: number;
  y: number;
  born: number;
  color: readonly number[];
  big: boolean;
};
type Floater = {
  x: number;
  y: number;
  text: string;
  color: string;
  born: number;
  row: number;
};

const sparks: Spark[] = [];
const rings: Ring[] = [];
const floaters: Floater[] = [];
let flashAt = -10000;
const GOLD = [255, 196, 110];

const burst = (
  idx: number,
  color: readonly number[],
  count: number,
  power = 1,
  delay = 0
): void => {
  const born = performance.now() + delay;
  for (let n = 0; n < count; n++) {
    const a = Math.random() * Math.PI * 2;
    const speed = (0.4 + Math.random() * 0.9) * power;
    sparks.push({
      x: idxX(idx),
      y: idxY(idx),
      z: 0.1,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      vz: (1.2 + Math.random() * 1.6) * power,
      born,
      life: 500 + Math.random() * 600,
      color,
      size: 1 + Math.random() * 1.6,
    });
  }
};

const float = (idx: number, text: string, color = '#ffd28a'): void => {
  // Labels from the same moment stack instead of piling on top of each other.
  const row = floaters.filter(
    (f) => f.x === idxX(idx) && f.y === idxY(idx)
  ).length;
  floaters.push({
    x: idxX(idx),
    y: idxY(idx),
    text,
    color,
    born: performance.now() + row * 180,
    row,
  });
};

// ---- HUD --------------------------------------------------------------------

let toastTimer = 0;
const toast = (message: string, ms = 2600): void => {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), ms);
};

const LOW_LIGHT = 5;

/** Light in lamps the player can pick up, by tile. Your own lamps stay put. */
const othersLamps = (): Map<number, number> =>
  new Map(
    [...lamps.values()].filter((l) => !l.mine).map((l) => [l.idx, l.light])
  );

/** Where the remaining light can still earn something, from what the explorer can see. */
const lowLightTip = (): string => {
  const today = session?.dayIdx ?? 0;
  const relicDeed = deeds.find((d) => d.id === 'relic');
  const depthDeed = deeds.find((d) => d.id === 'depth');
  let relic: number | null = null;
  if (relicDeed && !relicDeed.done)
    for (const r of relics.values()) if (r.region === today) relic = r.idx;
  return adviceText(
    lowLightAdvice({
      pos,
      light,
      isFloor: (i) => kind.get(i) === FLOOR,
      trod,
      flasks,
      lamps: new Set(othersLamps().keys()),
      relic,
      depthRow:
        depthDeed && !depthDeed.done ? (today + 1) * REGION_H - 1 : null,
    })
  );
};

const currentTip = (): string => {
  if (!session) return '';
  if (tipOverride) return tipOverride;
  if (!session.loggedIn)
    return 'Log in to Reddit to carry a lantern. Until then you can look along the lit trails.';
  if (light <= 0)
    return 'Your lantern is dry. Trails already lit still cost nothing to walk.';
  if (!burnedToday && session.walkLessons.dark)
    return 'Tap a tile to walk there. Each dark tile burns 1 light.';
  if (hint.near) return 'Your flame strains toward something very close.';
  if (light <= LOW_LIGHT) return lowLightTip();
  if (trailBy) return `You walk the trail u/${trailBy} lit. It costs no light.`;
  if (hint.dir !== null)
    return deeds.some((d) => d.id === 'relic' && d.done)
      ? 'Your flame turns toward the echo, a small silver relic hidden elsewhere.'
      : "Your flame leans toward today's relic.";
  return "You hold today's relic. Spend what light you have left on new ground.";
};

let selectedSign: number | null = null;
let kindlePending = false;

/** Underfoot first, then each reachable neighbour in stable compass order. */
const nearbySigns = (): SignView[] => {
  const nearby: SignView[] = [];
  const here = signs.get(pos);
  if (here) nearby.push(here);
  for (const [dx, dy] of NEIGHBOURS) {
    const x = idxX(pos) + dx;
    const y = idxY(pos) + dy;
    if (x < 0 || y < 0 || x >= CAVE_W || y >= CAVE_H) continue;
    const sign = signs.get(toIdx(x, y));
    if (sign) nearby.push(sign);
  }
  return nearby;
};

const renderDeeds = (popId?: string): void => {
  deedsEl.replaceChildren(
    ...deeds.map((d) => {
      const pip = document.createElement('span');
      pip.className = `deed-pip${d.done ? ' done' : ''}${
        d.id === popId ? ' pop' : ''
      }`;
      return pip;
    })
  );
  deedListEl.replaceChildren(
    ...deeds.map((d) => {
      const li = document.createElement('li');
      if (d.done) li.className = 'done';
      li.textContent = d.label;
      return li;
    })
  );
  const done = deeds.filter((d) => d.done).length;
  deedsEl.setAttribute(
    'aria-label',
    `Today's deeds: ${done} of ${deeds.length} done`
  );
};

const refreshHud = (bump = false): void => {
  if (!session) return;
  regionEl.textContent = regionInfo(theme, regionOf(pos)).name;
  dayEl.textContent = `Day ${session.dayIdx + 1} of ${REGION_COUNT} · ${
    session.community.explorersToday
  } exploring`;
  reportCheckpoint(session, 'entry');
  const low = session.loggedIn && light > 0 && light <= LOW_LIGHT;
  const spent = session.loggedIn && light <= 0;
  lightEl.classList.toggle('low', low);
  lightEl.classList.toggle('empty', spent);
  lightLabelEl.textContent = spent
    ? 'Out of light'
    : low
    ? 'Low light'
    : 'Light';
  lightNumEl.textContent = String(light);
  lightFillEl.style.width = `${Math.min(100, (light / maxLight) * 100)}%`;
  if (bump) {
    lightNumEl.classList.remove('bump');
    void lightNumEl.offsetWidth;
    lightNumEl.classList.add('bump');
  }
  tipEl.textContent = currentTip();
  endBtn.textContent = spent ? "See today's result" : 'View progress';
  endBtn.classList.toggle('ready', spent);
  endBtn.hidden = !session.loggedIn;
  endBtn.disabled = busy;
  signBtn.disabled = busy;
  lampBtn.hidden =
    !session.loggedIn || !canLamp || light < 1 || lamps.has(pos) || busy;
  lampBtn.setAttribute(
    'aria-label',
    `Leave ${Math.min(light, LAMP_MAX)} light here as a lamp`
  );
  deedsEl.hidden = !session.loggedIn;

  const nearby = busy ? [] : nearbySigns();
  const index = Math.max(
    0,
    nearby.findIndex((sign) => sign.idx === selectedSign)
  );
  const near = nearby[index];
  signBtn.hidden = !session.loggedIn || !canSign || signs.has(pos) || busy;
  signCardEl.hidden = !near || signSheetEl.open;
  if (near) {
    selectedSign = near.idx;
    nextSignBtn.hidden = nearby.length < 2;
    nextSignBtn.textContent = `Next sign · ${index + 1}/${nearby.length}`;
    el('sign-phrase').textContent = `"${SIGN_PHRASES[near.phrase] ?? '...'}"`;
    const warmth = near.kindles === 1 ? '1 kindle' : `${near.kindles} kindles`;
    el('sign-by').textContent = near.mine
      ? `Your sign · ${warmth}`
      : `u/${near.by} · ${warmth}`;
    kindleBtn.hidden = !session.loggedIn || near.mine;
    kindleBtn.disabled = kindleBtn.hidden || near.kindled || kindlePending;
    kindleBtn.textContent = near.kindled ? 'Kindled' : 'Kindle · +1 light';
  }
};

const setDeedsExpanded = (expanded: boolean): void => {
  deedListEl.hidden = !expanded;
  deedsEl.setAttribute('aria-expanded', String(expanded));
};

deedsEl.addEventListener('click', () =>
  setDeedsExpanded(Boolean(deedListEl.hidden))
);

// ---- Pathfinding ------------------------------------------------------------

const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Cheapest walk over tiles we can see. Stepping on untrodden tiles costs
 * light, so the route burns as little as it can, then takes the fewest steps.
 */
const findPath = (from: number, to: number): number[] | null => {
  if (kind.get(to) !== FLOOR) return null;
  const DARK = 10000;
  const best = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const open: [number, number][] = [[0, from]];
  while (open.length > 0) {
    let at = 0;
    for (let i = 1; i < open.length; i++) {
      if ((open[i] as [number, number])[0] < (open[at] as [number, number])[0])
        at = i;
    }
    const [cost, cur] = open.splice(at, 1)[0] as [number, number];
    if (cur === to) break;
    if (cost > (best.get(cur) ?? Infinity)) continue;
    for (const [dx, dy] of NEIGHBOURS) {
      const x = idxX(cur) + dx;
      const y = idxY(cur) + dy;
      if (x < 0 || y < 0 || x >= CAVE_W || y >= CAVE_H) continue;
      const n = toIdx(x, y);
      if (kind.get(n) !== FLOOR) continue;
      const next =
        cost + 1 + (trod.has(n) ? 0 : water.has(n) ? DARK * 2 : DARK);
      if (next < (best.get(n) ?? Infinity)) {
        best.set(n, next);
        prev.set(n, cur);
        open.push([next, n]);
      }
    }
  }
  if (!prev.has(to)) return null;
  const path: number[] = [];
  for (let at = to; at !== from; at = prev.get(at) as number) path.unshift(at);
  return path;
};

// ---- Walking ----------------------------------------------------------------

const accentOf = (region: number): readonly number[] => ACCENTS[region] ?? GOLD;
/** Echo relics are silver, so they never read as the day's main relic. */
const ECHO: readonly number[] = [210, 225, 240];

const celebrate = (event: GameEvent, at: number): void => {
  if (event.type === 'flask') {
    flasks.delete(event.idx);
    burst(event.idx, GOLD, 18);
    rings.push({
      x: idxX(event.idx),
      y: idxY(event.idx),
      born: performance.now(),
      color: GOLD,
      big: false,
    });
    float(event.idx, `+${event.light} light`);
    sfx.flask();
    return;
  }
  if (event.type === 'relic') {
    const name = regionInfo(theme, event.region).name;
    const color = accentOf(event.region);
    burst(at, color, 46, 1.5);
    burst(at, [255, 255, 255], 14, 1.1, 120);
    rings.push({
      x: idxX(at),
      y: idxY(at),
      born: performance.now(),
      color,
      big: true,
    });
    flashAt = performance.now();
    sfx.relic();
    float(
      at,
      event.first
        ? 'First to the relic!'
        : event.watch
        ? `First of the ${event.watch} watch!`
        : 'Relic found',
      '#ffffff'
    );
    toast(
      event.first
        ? `You reach the relic of ${name} before anyone else. +10`
        : event.watch
        ? `First to the relic in the ${event.watch} watch. +10`
        : `You reach the relic of ${name}.`,
      3400
    );
    return;
  }
  if (event.type === 'echo') {
    burst(at, [210, 225, 240], 30, 1.2);
    sfx.relic();
    float(at, event.first ? 'First to the echo!' : 'Echo found', '#ffffff');
    toast(
      event.first
        ? 'You reach the echo before anyone else. +5'
        : 'You reach the echo. +5',
      3200
    );
    return;
  }
  if (event.type === 'shade') {
    burst(event.idx, [120, 90, 170], 26, 1.1);
    sfx.out();
    float(pos, `-${event.light} light`, '#b9a3ff');
    toast(
      `A shade brushes your flame and drains ${event.light} light. They only find explorers who are walking.`,
      3800
    );
    return;
  }
  if (event.type === 'lamp') {
    lamps.delete(event.idx);
    burst(event.idx, GOLD, 22, 1.1);
    sfx.flask();
    float(event.idx, `+${event.light} light`);
    toast(
      `You take up the lamp u/${event.by} left: +${event.light} light.`,
      3600
    );
    return;
  }
  sfx.deed();
  float(at, `Deed done +${event.score}`);
  toast(`Deed done: ${DEED_LABELS[event.id]}`, 3000);
  renderDeeds(event.id);
};

const walkTo = async (target: number): Promise<void> => {
  if (!session || busy || target === pos) return;
  if (!session.loggedIn) {
    toast('Log in to Reddit to carry a lantern.');
    return;
  }
  const full = findPath(pos, target);
  if (!full || full.length === 0) return;
  const { path } = previewWalk(full, light, trod, flasks, water, othersLamps());
  if (path.length === 0) {
    toast(
      'Your lantern is dry. Trails already lit still cost nothing to walk.'
    );
    return;
  }

  busy = true;
  hover = null;
  setDeedsExpanded(false);
  refreshHud();
  const moves = path;
  walk = { path: moves, from: pos, startedAt: performance.now() };
  sfx.walk(
    moves.map((step) => !trod.has(step)),
    STEP_MS
  );
  const request = call<StepResponse>('/api/step', { path });
  const walked = new Promise<void>((resolve) =>
    window.setTimeout(resolve, moves.length * STEP_MS)
  );

  try {
    const [out] = await Promise.all([request, walked]);
    const now = performance.now();
    absorbTiles(out.tiles, now);
    const color = accentOf(regionOf(out.pos));
    out.trodNew.forEach((i, n) => {
      trod.add(i);
      fresh.add(i);
      mine.add(i);
      burst(i, color, 5, 0.7, Math.max(0, n - out.trodNew.length + 6) * 40);
    });
    // Tiles on the route that someone else lit a moment ago are trails too.
    const walkedUpTo = path.lastIndexOf(out.pos);
    if (walkedUpTo >= 0) reportCheckpoint(session, 'walk');
    if (out.trodNew.length) reportCheckpoint(session, 'light');
    tipOverride = walkHint(walkedUpTo + 1, out.trodNew.length, out.trailBy);
    for (let n = 0; n <= walkedUpTo; n++) trod.add(path[n] as number);
    for (const f of out.flasks) flasks.add(f);
    for (const r of out.relics) relics.set(r.idx, r);
    for (const s of out.signs) signs.set(s.idx, s);
    for (const l of out.lamps) lamps.set(l.idx, l);
    deeds = out.deeds;
    trailBy = out.trailBy;
    if (out.trodNew.length > 0)
      float(out.pos, `+${out.trodNew.length} lit`, 'rgba(236,229,211,0.9)');
    for (const event of out.events) celebrate(event, out.pos);
    const gained = out.light > light;
    const dimmed = light > LOW_LIGHT && out.light <= LOW_LIGHT && out.light > 0;
    if (out.trodNew.length > 0) burnedToday = true;
    pos = out.pos;
    light = out.light;
    hint = out.hint;
    renderDeeds(out.events.find((e) => e.type === 'deed')?.id);
    if (dimmed && out.events.length === 0) toast(lowLightTip(), 4200);
    if (light <= 0 && out.trodNew.length > 0) {
      sfx.out();
      window.setTimeout(() => void showResult(), 1300);
    }
    busy = false;
    refreshHud(gained);
  } catch {
    // The server may already have spent the light. Never resend this path.
    walk = null;
    await loadSession(true);
  } finally {
    walk = null;
    drawX = idxX(pos);
    drawY = idxY(pos);
  }
};

// ---- Signs ------------------------------------------------------------------

el('phrases').replaceChildren(
  ...SIGN_PHRASES.map((text, n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = text;
    b.addEventListener('click', () => void leaveSign(n));
    return b;
  })
);

const leaveSign = async (phrase: number): Promise<void> => {
  signSheetEl.close();
  try {
    const out = await call<SignResponse>('/api/sign', { phrase });
    signs.set(out.sign.idx, out.sign);
    canSign = false;
    deeds = out.deeds;
    burst(out.sign.idx, GOLD, 14, 0.8);
    sfx.sign();
    renderDeeds();
    for (const event of out.events) celebrate(event, out.sign.idx);
    if (out.events.length === 0)
      toast(
        'Your sign stands. Explorers who pass can kindle it to thank you.',
        3200
      );
  } catch (error) {
    toast(error instanceof Error ? error.message : 'The sign would not stand.');
  }
  const returnToMap = document.activeElement === signBtn;
  refreshHud();
  if (returnToMap && signBtn.hidden) endBtn.focus();
};

signSheetEl.addEventListener('close', () => {
  refreshHud();
  (signBtn.hidden ? endBtn : signBtn).focus();
});

signBtn.addEventListener('click', () => {
  setDeedsExpanded(false);
  signSheetEl.showModal();
  refreshHud();
});
el('sign-cancel').addEventListener('click', () => {
  signSheetEl.close();
});

nextSignBtn.addEventListener('click', () => {
  const nearby = nearbySigns();
  if (nearby.length < 2) return;
  const index = nearby.findIndex((sign) => sign.idx === selectedSign);
  selectedSign = nearby[(index + 1) % nearby.length]?.idx ?? null;
  refreshHud();
});

kindleBtn.addEventListener('click', async () => {
  const idx = selectedSign;
  if (idx === null || kindlePending) return;
  const sign = signs.get(idx);
  if (!session?.loggedIn || !sign || sign.mine || sign.kindled) return;
  kindlePending = true;
  kindleBtn.disabled = true;
  try {
    const out = await call<KindleResponse>('/api/kindle', { idx });
    signs.set(idx, { ...sign, kindles: out.kindles, kindled: true });
    light = out.light;
    burst(idx, GOLD, 16, 0.9);
    sfx.kindle();
    float(idx, '+1 light');
    kindlePending = false;
    refreshHud(true);
  } catch (error) {
    kindlePending = false;
    toast(error instanceof Error ? error.message : 'The spark did not catch.');
    refreshHud();
  }
});

// ---- Lamps ------------------------------------------------------------------

const LAMP_MAX = 15;
let lampArmedUntil = 0;

/** Two taps: the first says what will happen, the second leaves the lamp. */
lampBtn.addEventListener('click', async () => {
  if (busy || !canLamp || light < 1) return;
  const amount = Math.min(light, LAMP_MAX);
  if (performance.now() > lampArmedUntil) {
    lampArmedUntil = performance.now() + 4000;
    toast(
      `Tap again to leave ${amount} light here for the next explorer.`,
      4000
    );
    return;
  }
  lampArmedUntil = 0;
  busy = true;
  refreshHud();
  try {
    const out = await call<LampResponse>('/api/lamp', {});
    lamps.set(out.lamp.idx, out.lamp);
    light = out.light;
    canLamp = false;
    burst(out.lamp.idx, GOLD, 20, 1);
    sfx.kindle();
    toast(
      `Your lamp burns here with ${out.lamp.light} light for whoever comes next.`,
      3800
    );
  } catch (error) {
    toast(
      error instanceof Error ? error.message : 'The lamp would not stay lit.'
    );
  } finally {
    busy = false;
    refreshHud(true);
  }
});

// ---- Result card ------------------------------------------------------------

const setText = (id: string, text: string): void => {
  el(id).textContent = text;
};

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A small round Snoovatar for lists, or an empty spacer when there is none. */
const avatarBadge = (url: string | null): HTMLElement => {
  const badge = document.createElement('span');
  badge.className = 'avatar';
  if (url) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => img.remove();
    badge.append(img);
  }
  return badge;
};

const showShareState = (started: boolean, posted: boolean): void => {
  const canPost = started && !posted;
  el('share-preview').hidden = !canPost;
  shareBtn.hidden = !canPost;
  shareBtn.disabled = !canPost;
  setText(
    'share-note',
    posted
      ? "Your snapshot is posted in this post's share thread. Later steps won't change it."
      : !started
      ? "Take a step to start today's snapshot."
      : 'You can post one snapshot a day. It shows the shape of your walk and keeps every location secret.'
  );
};

let resultOpening: { deadline: number; region: string | null } | null = null;
let openingTimer = 0;

const updateOpening = (): void => {
  window.clearTimeout(openingTimer);
  if (!resultOpening || !veilEl.open) return;
  const remaining = resultOpening.deadline - Date.now();
  const { text, delay } = nextOpening(resultOpening.region, remaining);
  setText('tomorrow', text);
  if (delay > 0) {
    openingTimer = window.setTimeout(updateOpening, delay);
    return;
  }
  // All stats and actions below belong to the previous descent.
  const restoreFocus = el('result-extra').contains(document.activeElement);
  el('card-kicker').hidden = true;
  el('result-stats').hidden = true;
  el('result-extra').hidden = true;
  setText('card-title', 'A new descent is ready');
  setText('card-close', "Open today's descent");
  if (restoreFocus) el('card-close').focus();
};

const resultHasReset = (): boolean =>
  resultOpening !== null && Date.now() >= resultOpening.deadline;

const openCurrentDescent = async (): Promise<void> => {
  const button = el<HTMLButtonElement>('card-close');
  if (button.disabled) return;
  const opening = resultOpening;
  button.disabled = true;
  try {
    const summary = await call<SummaryResponse>('/api/summary');
    if (!veilEl.open || resultOpening !== opening) return;
    if (summary.todayUrl) navigateTo(summary.todayUrl);
    else window.location.reload();
  } catch {
    if (veilEl.open && resultOpening === opening)
      setText('tomorrow', "Could not open today's descent. Try again.");
  } finally {
    button.disabled = false;
    if (veilEl.open && resultOpening === opening) button.focus();
  }
};

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateOpening();
});

const showResult = async (): Promise<void> => {
  if (!session || !session.loggedIn) return;
  try {
    const r = await call<ResultResponse>('/api/end', {});
    setText('card-kicker', `Day ${session.dayIdx + 1} · ${r.todayRegion}`);
    setText('card-title', light > 0 ? 'Your progress' : "Today's result");
    setText('st-tiles', String(r.tilesToday));
    setText(
      'st-tiles-label',
      r.tilesToday === 1 ? 'tile you lit today' : 'tiles you lit today'
    );
    const trailNote = el('trail-note');
    const notes: string[] = [];
    if (r.trailWalkers > 0)
      notes.push(
        `${r.trailWalkers} ${
          r.trailWalkers === 1 ? 'explorer' : 'explorers'
        } walked trails you lit today. +2 for each.`
      );
    if (r.lampCarriers.length > 0)
      notes.push(
        `u/${r.lampCarriers.join(', u/')} took up your lamp. +5 for each.`
      );
    else if (r.canLamp)
      notes.push(
        `You can leave your ${Math.min(
          r.light,
          LAMP_MAX
        )} light in a lamp with the lantern button by the map.`
      );
    trailNote.hidden = notes.length === 0;
    trailNote.textContent = notes.join(' ');
    setText('st-streak', String(r.streak));
    setText(
      'st-shield',
      r.shieldReady
        ? '🛡️ One missed day this week is covered'
        : "🛡️ This week's shield is used"
    );
    setText('st-rank', r.rank > 0 ? `#${r.rank}` : '–');
    setText(
      'st-rank-label',
      r.explorers > 0 ? `of ${r.explorers} this week` : 'rank this week'
    );

    el('card-deeds').replaceChildren(
      ...r.deeds.map((d) => {
        const li = document.createElement('li');
        if (d.done) li.className = 'done';
        const note = document.createElement('span');
        note.className = 'deed-note';
        let label = d.label;
        if (d.id === 'relic' && !d.done) {
          label = r.relicFoundBy
            ? `Find today's relic (u/${r.relicFoundBy} got there first)`
            : "Find today's relic (still unclaimed)";
        }
        if (d.done) note.textContent = '+5';
        li.append(label, note);
        return li;
      })
    );

    const pct =
      r.community.total > 0
        ? Math.round((r.community.mapped / r.community.total) * 100)
        : 0;
    setText('mapped-pct', `${pct}%`);
    el('mapped-fill').style.width = `${pct}%`;
    setText(
      'mapped-sub',
      `${r.community.explorersToday} ${
        r.community.explorersToday === 1 ? 'explorer' : 'explorers'
      } today · ${r.community.mapped} of ${r.community.total} tiles walked`
    );

    const goal = r.community.goal;
    setText(
      'goal-note',
      goal.mapped >= goal.needed
        ? `Goal reached: everyone gets +${goal.light} light tomorrow.`
        : `Today's goal: ${goal.mapped} of ${goal.needed} tiles in ${r.todayRegion}. Reach it and everyone gets +${goal.light} light tomorrow.`
    );

    const list = el('leaders');
    list.replaceChildren();
    r.leaders.forEach((row, i) => {
      const li = document.createElement('li');
      if (row.name === session?.username) li.className = 'me';
      const who = document.createElement('span');
      const place = document.createElement('span');
      place.className = 'pos';
      place.textContent = `${i + 1}`;
      who.append(place, avatarBadge(row.avatar), `u/${row.name}`);
      const score = document.createElement('span');
      score.textContent = String(row.score);
      li.append(who, score);
      list.append(li);
    });

    const t = r.title;
    setText('title-name', t.title);
    setText(
      'title-next',
      t.nextAt === null
        ? `${t.tiles} tiles lit all-time`
        : `${t.nextAt - t.tiles} tiles to ${t.nextTitle}`
    );
    const span =
      t.nextAt === null ? 1 : (t.tiles - t.from) / (t.nextAt - t.from);
    el('title-fill').style.width = `${Math.round(Math.min(1, span) * 100)}%`;

    el('share-preview').innerHTML = r.shareText
      .split('  \n')
      .map((line) => escapeHtml(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'))
      .join('<br>');
    showShareState(r.started, r.shared);
    joinBtn.hidden = r.joined || !r.subreddit;
    joinBtn.disabled = false;
    joinBtn.textContent = `Join r/${r.subreddit ?? ''} for tomorrow's region`;
    setText(
      'card-close',
      light > 0 ? `Keep exploring (${light} light left)` : 'Back to the map'
    );
    el<HTMLDetailsElement>('result-details').open = false;
    el('card-kicker').hidden = false;
    el('result-stats').hidden = false;
    el('result-extra').hidden = false;
    resultOpening = resultOpeningFor(r, session);
    setDeedsExpanded(false);
    veilEl.showModal();
    updateOpening();
    el('card').scrollTop = 0;
    el('card-close').focus({ preventScroll: true });
  } catch (error) {
    toast(
      error instanceof Error ? error.message : 'Could not load your result.'
    );
    return;
  }
  if (light <= 0) reportCheckpoint(session, 'result');
};

shareBtn.addEventListener('click', async () => {
  if (resultHasReset()) {
    updateOpening();
    return;
  }
  shareBtn.disabled = true;
  try {
    await call<ShareResponse>('/api/share', {});
    showShareState(true, true);
    el('card-close').focus({ preventScroll: true });
  } catch (error) {
    shareBtn.disabled = false;
    toast(
      error instanceof Error ? error.message : 'Could not post your result.'
    );
  }
});

joinBtn.addEventListener('click', async () => {
  joinBtn.disabled = true;
  try {
    await call<JoinResponse>('/api/join', {});
    joinBtn.hidden = true;
    toast('You joined. A new region opens at 00:00 UTC every day.', 3200);
  } catch (error) {
    joinBtn.disabled = false;
    toast(error instanceof Error ? error.message : 'Could not join right now.');
  }
});

endBtn.addEventListener('click', () => void showResult());
el('card-close').addEventListener('click', () => {
  if (resultHasReset()) void openCurrentDescent();
  else veilEl.close();
});
veilEl.addEventListener('close', () => {
  window.clearTimeout(openingTimer);
  resultOpening = null;
  endBtn.focus();
});

// ---- Input ------------------------------------------------------------------

// Inverse of the isometric projection, onto the floor plane.
const tileAt = (clientX: number, clientY: number): number | null => {
  const a = (clientX - centerX) / (tw / 2) + camX - camY;
  const b = (clientY - viewH / 2 - offY) / (th / 2) + camX + camY;
  const x = Math.round((a + b) / 2);
  const y = Math.round((b - a) / 2);
  if (x < 0 || y < 0 || x >= CAVE_W || y >= CAVE_H) return null;
  return toIdx(x, y);
};

const soundBtn = el<HTMLButtonElement>('sound-btn');
const showSound = (): void => {
  soundBtn.classList.toggle('off', isMuted());
  soundBtn.setAttribute(
    'aria-label',
    isMuted() ? 'Turn sound on' : 'Turn sound off'
  );
};
soundBtn.addEventListener('click', () => {
  unlockSound();
  setMuted(!isMuted());
  showSound();
});
showSound();

// One finger or the mouse: tap to walk, drag to look around. Two fingers: pinch to zoom.
const pointers = new Map<
  number,
  { x: number; y: number; startX: number; startY: number }
>();
let dragged = false;
let pinchFrom = 0;
let zoomFrom = 1;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 1.7;

const setZoom = (next: number): void => {
  zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
  resize();
};

const spread = (): number => {
  const [a, b] = [...pointers.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
};

canvas.addEventListener('pointerdown', (event) => {
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {
    // Capture is a nicety: dragging still works without it.
  }
  pointers.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY,
    startX: event.clientX,
    startY: event.clientY,
  });
  if (pointers.size === 1) dragged = false;
  if (pointers.size === 2) {
    pinchFrom = spread();
    zoomFrom = zoom;
    dragged = true;
  }
});

canvas.addEventListener('pointermove', (event) => {
  const p = pointers.get(event.pointerId);
  if (p) {
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    p.x = event.clientX;
    p.y = event.clientY;
    if (pointers.size === 2) {
      if (pinchFrom > 0) setZoom((zoomFrom * spread()) / pinchFrom);
      return;
    }
    if (!dragged && Math.hypot(p.x - p.startX, p.y - p.startY) > 10)
      dragged = true;
    if (dragged) {
      // Screen movement back onto the tile grid, so the map follows the finger.
      const a = dx / (tw / 2);
      const b = dy / (th / 2);
      const gx = (a + b) / 2;
      const gy = (b - a) / 2;
      panX -= gx;
      panY -= gy;
      camX -= gx;
      camY -= gy;
      hover = null;
    }
    return;
  }
  // With a mouse, show the route and what it will cost before committing.
  if (event.pointerType !== 'mouse' || busy || !session?.loggedIn) return;
  const target = tileAt(event.clientX, event.clientY);
  if (target === hover?.target) return;
  hover = null;
  if (target === null || target === pos || kind.get(target) !== FLOOR) return;
  const full = findPath(pos, target);
  if (!full) return;
  hover = {
    target,
    ...previewWalk(full, light, trod, flasks, water, othersLamps()),
  };
});
canvas.addEventListener('pointerleave', () => {
  hover = null;
});

const release = (event: PointerEvent): void => {
  const wasTap = pointers.size === 1 && !dragged;
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchFrom = 0;
  if (!wasTap || event.type === 'pointercancel') return;
  setDeedsExpanded(false);
  const target = tileAt(event.clientX, event.clientY);
  if (target === null) return;
  if (kind.get(target) === FLOOR) void walkTo(target);
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

canvas.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    setZoom(zoom * Math.exp(-event.deltaY * 0.0015));
  },
  { passive: false }
);

// ---- Moderator refill -------------------------------------------------------
// Type "refill" on a keyboard, or tap the light counter five times quickly.
// The server only honours it for moderators of the subreddit.

const refill = async (): Promise<void> => {
  if (busy || !session?.loggedIn) return;
  try {
    const out = await call<RefillResponse>('/api/refill', {});
    light = out.light;
    maxLight = out.maxLight;
    burnedToday = true;
    veilEl.close();
    burst(pos, GOLD, 30, 1.2);
    sfx.flask();
    toast('Lantern refilled. Moderator test mode.', 2400);
    refreshHud(true);
  } catch {
    // Not a moderator: nothing happens, so the code stays a secret.
  }
};

let typed = '';
window.addEventListener('keydown', (event) => {
  if (event.key.length !== 1) return;
  typed = (typed + event.key.toLowerCase()).slice(-6);
  if (typed === 'refill') {
    typed = '';
    void refill();
  }
});

let taps: number[] = [];
lightEl.addEventListener('click', () => {
  const now = performance.now();
  taps = [...taps.filter((t) => now - t < 2000), now];
  if (taps.length >= 5) {
    taps = [];
    void refill();
  }
});

// ---- Theme cheat ------------------------------------------------------------
// Type "biome" on a keyboard, or tap the region name five times quickly, to try
// the next theme. It only changes this screen, so it is safe for anyone to use.

let themeOverride: ThemeId | null = null;

const nextTheme = (): void => {
  const next = THEME_ORDER[
    (THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length
  ] as ThemeId;
  themeOverride = next;
  applyTheme(next);
  shade.clear();
  toast(`${THEMES[next].name}. Only you see this change.`, 2200);
  sfx.deed();
  refreshHud();
};

let typedTheme = '';
window.addEventListener('keydown', (event) => {
  if (event.key.length !== 1) return;
  typedTheme = (typedTheme + event.key.toLowerCase()).slice(-5);
  if (typedTheme === 'biome') {
    typedTheme = '';
    nextTheme();
  }
});

let regionTaps: number[] = [];
regionEl.addEventListener('click', () => {
  const now = performance.now();
  regionTaps = [...regionTaps.filter((t) => now - t < 2000), now];
  if (regionTaps.length >= 5) {
    regionTaps = [];
    nextTheme();
  }
});

// ---- How to play ------------------------------------------------------------

const showHelp = (): void => {
  setDeedsExpanded(false);
  helpEl.showModal();
  helpClose.focus();
};

const hideHelp = (): void => {
  helpEl.close();
};

helpEl.addEventListener('close', () => el('help-btn').focus());
el('help-btn').addEventListener('click', showHelp);
helpClose.addEventListener('click', hideHelp);

/** What other explorers did with your work while you were gone. */
const showAway = (report: AwayReport, streak: number): void => {
  const lines: [string, string][] = [];
  if (report.trailWalkers > 0)
    lines.push([
      '👣',
      `${report.trailWalkers} ${
        report.trailWalkers === 1 ? 'explorer' : 'explorers'
      } walked trails you lit.`,
    ]);
  if (report.lampTakers.length > 0)
    lines.push([
      '🕯️',
      `u/${report.lampTakers.join(' and u/')} took up your lamp.`,
    ]);
  if (report.kindles > 0)
    lines.push([
      '🔥',
      report.kindles === 1
        ? 'Your signs were kindled once.'
        : `Your signs were kindled ${report.kindles} times.`,
    ]);
  if (report.goalMet)
    lines.push([
      '🏮',
      `The subreddit met yesterday's goal, so your lantern holds ${report.goalLight} more light today.`,
    ]);
  if (report.shielded)
    lines.push([
      '🛡️',
      `You missed a day, and this week's shield kept your ${streak}-day streak.`,
    ]);
  el('away-list').replaceChildren(
    ...lines.map(([icon, text]) => {
      const li = document.createElement('li');
      const mark = document.createElement('span');
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = icon;
      li.append(mark, text);
      return li;
    })
  );
  setText(
    'away-score',
    report.score > 0
      ? `You earned ${report.score} score while you were away.`
      : ''
  );
  awayEl.showModal();
};
el('away-close').addEventListener('click', () => awayEl.close());
helpEl.addEventListener('click', (event) => {
  if (event.target === helpEl) hideHelp();
});
window.addEventListener('keydown', (event) => {
  if (
    !helpEl.open &&
    !signSheetEl.open &&
    !veilEl.open &&
    (event.key === '?' || event.key === 'h')
  ) {
    showHelp();
  }
});

window.addEventListener('keydown', (event) => {
  const moves: Record<string, readonly [number, number]> = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    w: [0, -1],
    s: [0, 1],
    a: [-1, 0],
    d: [1, 0],
  };
  const move = moves[event.key];
  if (!move) return;
  if (veilEl.open || signSheetEl.open || helpEl.open) return;
  event.preventDefault();
  unlockSound();
  if (busy) return;
  const x = idxX(pos) + move[0];
  const y = idxY(pos) + move[1];
  if (x < 0 || y < 0 || x >= CAVE_W || y >= CAVE_H) return;
  const target = toIdx(x, y);
  if (kind.get(target) === FLOOR) void walkTo(target);
});

// ---- Drawing ----------------------------------------------------------------

type Segment = { left: number; right: number; width: number };

/** Screens of a folding or dual-screen device, side by side. Empty on ordinary screens. */
const sideBySideScreens = (): Segment[] => {
  const segments = (
    window as unknown as { viewport?: { segments?: Segment[] } }
  ).viewport?.segments;
  if (!segments || segments.length !== 2) return [];
  const [a, b] = segments as [Segment, Segment];
  return Math.abs(a.left - b.left) > 1 ? [a, b] : [];
};

const resize = (): void => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const screens = sideBySideScreens();
  const first = screens[0];
  centerX = first ? first.left + first.width / 2 : viewW / 2;
  document.body.classList.toggle('dual', screens.length === 2);
  // Size tiles from the shorter side, so landscape phones and tablets keep the same view.
  const span = Math.min(first ? first.width : viewW, viewH * 1.25, 820);
  // Phones show fewer, bigger tiles so they stay easy to tap.
  const across = span < 500 ? 5.6 : 7;
  tw = Math.round(Math.max(44, Math.min(120, (span / across) * zoom)));
  th = tw / 2;
  wh = Math.round(tw * 0.55);
  offY = Math.round(tw * 0.3);
};
window.addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);

/** Stable per-tile noise in 0..1, so rock and floor are not flat colour. */
const grain = (i: number): number => {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const mix = (a: readonly number[], b: readonly number[], t: number): string => {
  const c = (n: number): number =>
    Math.round((a[n] as number) + ((b[n] as number) - (a[n] as number)) * t);
  return `rgb(${c(0)},${c(1)},${c(2)})`;
};

const hexToRgb = (hex: string): number[] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const BLACK = [6, 8, 13];
const WHITE = [255, 255, 255];

const tint = (
  base: readonly number[],
  accent: readonly number[],
  t: number
): number[] => base.map((v, n) => v + ((accent[n] as number) - v) * t);

// What grows in each region: on top of the walls, on the floor, and painted on the walls.
type Flora = {
  top: 'stalagmite' | 'crystal' | 'tree' | 'pine' | 'antenna';
  floor: 'mushroom' | 'pool' | 'grass' | null;
  glyphs: boolean;
};

type Look = {
  top: number[];
  left: number[];
  right: number[];
  ground: number[];
  trail: number[];
  /** Background, centre then edge. */
  bg: [string, string];
  flora: Flora[];
  mote: 'dust' | 'firefly' | 'pixel';
};

const LOOKS: Record<ThemeId, Look> = {
  cave: {
    top: [62, 72, 98],
    left: [24, 29, 44],
    right: [40, 47, 70],
    ground: [32, 38, 55],
    trail: [84, 66, 46],
    bg: ['rgb(13,17,28)', 'rgb(4,5,9)'],
    flora: [
      { top: 'stalagmite', floor: 'mushroom', glyphs: false },
      { top: 'stalagmite', floor: 'mushroom', glyphs: false },
      { top: 'stalagmite', floor: 'pool', glyphs: false },
      { top: 'crystal', floor: null, glyphs: false },
      { top: 'stalagmite', floor: null, glyphs: false },
      { top: 'stalagmite', floor: 'mushroom', glyphs: true },
      { top: 'crystal', floor: 'pool', glyphs: false },
    ],
    mote: 'dust',
  },
  forest: {
    top: [46, 78, 48],
    left: [24, 32, 22],
    right: [36, 50, 32],
    ground: [30, 46, 32],
    trail: [96, 72, 44],
    bg: ['rgb(12,26,24)', 'rgb(3,8,7)'],
    flora: [
      { top: 'tree', floor: 'grass', glyphs: false },
      { top: 'pine', floor: 'grass', glyphs: false },
      { top: 'tree', floor: 'pool', glyphs: false },
      { top: 'tree', floor: 'mushroom', glyphs: false },
      { top: 'pine', floor: 'grass', glyphs: false },
      { top: 'tree', floor: 'mushroom', glyphs: true },
      { top: 'pine', floor: 'pool', glyphs: false },
    ],
    mote: 'firefly',
  },
  neon: {
    top: [44, 42, 68],
    left: [16, 14, 28],
    right: [28, 25, 46],
    ground: [22, 20, 36],
    trail: [44, 36, 74],
    bg: ['rgb(24,10,40)', 'rgb(5,3,12)'],
    flora: [
      { top: 'antenna', floor: null, glyphs: false },
      { top: 'antenna', floor: null, glyphs: true },
      { top: 'antenna', floor: 'pool', glyphs: false },
      { top: 'crystal', floor: null, glyphs: false },
      { top: 'antenna', floor: null, glyphs: false },
      { top: 'antenna', floor: null, glyphs: true },
      { top: 'crystal', floor: 'pool', glyphs: false },
    ],
    mote: 'pixel',
  },
};

type Palette = {
  top: number[];
  left: number[];
  right: number[];
  ground: number[];
};
let look: Look = LOOKS.cave;
let ACCENTS: number[][] = [];
let ROCK: Palette[] = [];
let FLORA: Flora[] = [];
let TRAIL: number[] = [];

/** Dresses the cave for a theme. Walls and ground take a little of each region's colour. */
const applyTheme = (id: ThemeId): void => {
  theme = id;
  look = LOOKS[id];
  ACCENTS = THEMES[id].regions.map((r) => hexToRgb(r.accent));
  ROCK = ACCENTS.map((a) => ({
    top: tint(look.top, a, 0.18),
    left: tint(look.left, a, 0.1),
    right: tint(look.right, a, 0.14),
    ground: tint(look.ground, a, 0.1),
  }));
  FLORA = look.flora;
  TRAIL = look.trail;
  document.body.dataset.theme = id;
  setSoundTheme(id);
  const kicker = document.getElementById('help-kicker');
  if (kicker) kicker.textContent = THEMES[id].tagline;
};
applyTheme('cave');

const HINT_VECTORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0.7, 0.7],
  [0, 1],
  [-0.7, 0.7],
  [-1, 0],
  [-0.7, -0.7],
  [0, -1],
  [0.7, -0.7],
];

const ease = (t: number): number => 1 - (1 - t) ** 3;
const rgba = (c: readonly number[], a: number): string =>
  `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// Dust drifting up through the lantern light, in tile units around the explorer.
const motes = Array.from({ length: 34 }, () => ({
  x: Math.random() * 9 - 4.5,
  y: Math.random() * 9 - 4.5,
  z: Math.random(),
  v: 0.00006 + Math.random() * 0.00012,
  s: Math.random(),
}));
// How much lantern light reaches each tile, eased so shadows slide rather than snap.
const shade = new Map<number, number>();
let lastFrame = 0;

/**
 * The tile the first-visit marker points at: the nearest dark tile, and among
 * equally near ones the one closest to the relic's direction.
 */
const firstStepTile = (): number | null => {
  if (
    !session ||
    !session.loggedIn ||
    !session.walkLessons.dark ||
    burnedToday ||
    busy
  )
    return null;
  if (helpEl.open || veilEl.open || light <= 0) return null;
  const angle = hint.dir === null ? Math.PI / 2 : (hint.dir * Math.PI) / 4;
  const dist = new Map<number, number>([[pos, 0]]);
  const queue = [pos];
  let best: number | null = null;
  let bestDist = Infinity;
  let bestScore = -Infinity;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head] as number;
    const d = dist.get(cur) as number;
    if (d >= bestDist || d > 12) break;
    for (const [dx, dy] of NEIGHBOURS) {
      const x = idxX(cur) + dx;
      const y = idxY(cur) + dy;
      if (x < 0 || y < 0 || x >= CAVE_W || y >= CAVE_H) continue;
      const i = toIdx(x, y);
      if (kind.get(i) !== FLOOR || dist.has(i)) continue;
      dist.set(i, d + 1);
      if (trod.has(i)) {
        queue.push(i);
        continue;
      }
      const vx = x - idxX(pos);
      const vy = y - idxY(pos);
      const score =
        (vx * Math.cos(angle) + vy * Math.sin(angle)) / Math.hypot(vx, vy);
      if (d + 1 < bestDist || score > bestScore) {
        bestDist = d + 1;
        bestScore = score;
        best = i;
      }
    }
  }
  return best;
};

const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

const draw = (frameTime: number): void => {
  requestAnimationFrame(draw);
  if (!session) return;
  const reduced = motionPreference.matches;
  // Keep ambient art still. Timed events use the real clock so they expire.
  const ambientTime = reduced ? 0 : frameTime;
  const dt = Math.min(64, frameTime - (lastFrame || frameTime));
  lastFrame = frameTime;

  // Lantern position along the current walk.
  let bob = 0;
  let stride = 0;
  const t = walk ? (frameTime - walk.startedAt) / STEP_MS : 0;
  const pose = walk && !reduced ? walkPose(walk.path, walk.from, t) : null;
  if (pose) {
    const { a, b, frac } = pose;
    drawX = idxX(a) + (idxX(b) - idxX(a)) * frac;
    drawY = idxY(a) + (idxY(b) - idxY(a)) * frac;
    const screenDx = idxX(b) - idxX(a) - (idxY(b) - idxY(a));
    if (screenDx !== 0) facing = Math.sign(screenDx);
    bob = Math.abs(Math.sin(frac * Math.PI)) * th * 0.14;
    stride = Math.sin(t * Math.PI);
  }
  // A dragged view drifts back to the explorer once they start walking.
  if (walk || pointers.size === 0) {
    const back = walk ? (reduced ? 1 : 0.2) : 0;
    panX -= panX * back;
    panY -= panY * back;
  }
  if (pointers.size === 0) {
    camX += (drawX + panX - camX) * (reduced ? 1 : 0.12);
    camY += (drawY + panY - camY) * (reduced ? 1 : 0.12);
  }

  const deep = ctx.createRadialGradient(
    viewW / 2,
    viewH * 0.55,
    0,
    viewW / 2,
    viewH * 0.55,
    Math.max(viewW, viewH) * 0.8
  );
  deep.addColorStop(0, look.bg[0]);
  deep.addColorStop(1, look.bg[1]);
  ctx.fillStyle = deep;
  ctx.fillRect(0, 0, viewW, viewH);

  const flicker =
    0.94 + 0.06 * Math.sin(ambientTime / 130) * Math.sin(ambientTime / 47);
  const reach = light > 0 ? 5.4 : 3.2;
  const ox = centerX - ((camX - camY) * tw) / 2;
  const oy = viewH / 2 + offY - ((camX + camY) * th) / 2;
  const isoX = (x: number, y: number): number => ox + ((x - y) * tw) / 2;
  const isoY = (x: number, y: number): number => oy + ((x + y) * th) / 2;
  const ageOf = (i: number): number =>
    reduced ? 1 : Math.min(1, (frameTime - (seenAt.get(i) ?? 0)) / 650);

  /** Lantern light on a tile, 0..1. Rock in the way casts a shadow. */
  const lightAt = (i: number, x: number, y: number): number => {
    const dx = x - drawX;
    const dy = y - drawY;
    const dist = Math.hypot(dx, dy);
    if (dist >= reach) {
      shade.delete(i);
      return 0;
    }
    let clear = 1;
    const samples = Math.ceil(dist * 2);
    for (let s = 1; s < samples; s++) {
      const tx = Math.round(drawX + (dx * s) / samples);
      const ty = Math.round(drawY + (dy * s) / samples);
      if (tx === x && ty === y) continue;
      if (kind.get(toIdx(tx, ty)) === WALL) {
        clear = 0.16;
        break;
      }
    }
    const was = shade.get(i) ?? clear;
    const eased = reduced ? clear : was + (clear - was) * Math.min(1, dt / 140);
    shade.set(i, eased);
    return (1 - dist / reach) * flicker * eased;
  };

  // Visible tiles: unproject the screen corners, with room for wall height.
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [cx, cy] of [
    [0, -th * 2],
    [viewW, -th * 2],
    [0, viewH + wh * 2 + th * 2],
    [viewW, viewH + wh * 2 + th * 2],
  ] as const) {
    const a = (cx - ox) / (tw / 2);
    const b = (cy - oy) / (th / 2);
    x0 = Math.min(x0, (a + b) / 2);
    x1 = Math.max(x1, (a + b) / 2);
    y0 = Math.min(y0, (b - a) / 2);
    y1 = Math.max(y1, (b - a) / 2);
  }
  x0 = Math.max(0, Math.floor(x0) - 1);
  x1 = Math.min(CAVE_W - 1, Math.ceil(x1) + 1);
  y0 = Math.max(0, Math.floor(y0) - 1);
  y1 = Math.min(CAVE_H - 1, Math.ceil(y1) + 1);

  const diamond = (cx: number, cy: number, w: number, h: number): void => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h / 2);
    ctx.lineTo(cx + w / 2, cy);
    ctx.lineTo(cx, cy + h / 2);
    ctx.lineTo(cx - w / 2, cy);
    ctx.closePath();
  };
  const ellipse = (cx: number, cy: number, rx: number, ry: number): void => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  };
  const poly = (...p: number[]): void => {
    ctx.beginPath();
    ctx.moveTo(p[0] as number, p[1] as number);
    for (let n = 2; n < p.length; n += 2)
      ctx.lineTo(p[n] as number, p[n + 1] as number);
    ctx.closePath();
  };
  const isWall = (x: number, y: number): boolean =>
    x >= 0 &&
    y >= 0 &&
    x < CAVE_W &&
    y < CAVE_H &&
    kind.get(toIdx(x, y)) === WALL;
  const isFloor = (x: number, y: number): boolean =>
    x >= 0 &&
    y >= 0 &&
    x < CAVE_W &&
    y < CAVE_H &&
    kind.get(toIdx(x, y)) === FLOOR;
  const isTrod = (x: number, y: number): boolean =>
    x < CAVE_W && y < CAVE_H && trod.has(toIdx(x, y));

  // ---- Pass 1: the floor, flat, so nothing standing on it can be painted over.
  const floorLight = new Map<number, number>();
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = toIdx(x, y);
      if (kind.get(i) !== FLOOR) continue;
      const age = ageOf(i);
      const near = lightAt(i, x, y);
      floorLight.set(i, near);
      const g = grain(i);
      const cx = isoX(x, y);
      const cy = isoY(x, y);
      const region = regionOf(i);
      const walked = trod.has(i);
      const lit = Math.min(1, ((walked ? 0.5 : 0.36) + 0.62 * near) * age);
      const pal = ROCK[region] ?? (ROCK[0] as Palette);
      diamond(cx, cy, tw + 1, th + 1);
      ctx.fillStyle = mix(
        BLACK,
        walked ? TRAIL : pal.ground,
        lit * (0.84 + g * 0.16)
      );
      ctx.fill();

      if (water.has(i)) {
        // Deep water: a cool sheen with a slow ripple. Costs 2 light while dark.
        const ripple = 0.5 + 0.5 * Math.sin(ambientTime / 700 + g * 6);
        diamond(cx, cy, tw * 0.9, th * 0.9);
        ctx.fillStyle = `rgba(70,140,210,${(0.28 + 0.12 * ripple) * lit})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(170,215,255,${0.25 * lit})`;
        ctx.lineWidth = 1;
        ellipse(
          cx,
          cy,
          tw * (0.12 + 0.12 * ripple),
          th * (0.12 + 0.12 * ripple)
        );
        ctx.stroke();
      }

      // Slab edges: a lit lip on the far side, a dark seam on the near side.
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(255,236,200,${0.07 * lit})`;
      ctx.beginPath();
      ctx.moveTo(cx - tw / 2 + 2, cy);
      ctx.lineTo(cx, cy - th / 2 + 1);
      ctx.lineTo(cx + tw / 2 - 2, cy);
      ctx.stroke();
      ctx.strokeStyle = `rgba(0,0,0,${0.3 * age})`;
      ctx.beginPath();
      ctx.moveTo(cx - tw / 2, cy);
      ctx.lineTo(cx, cy + th / 2);
      ctx.lineTo(cx + tw / 2, cy);
      ctx.stroke();

      // Contact shadow where rock stands behind the tile.
      ctx.fillStyle = `rgba(0,0,0,${0.3 * age})`;
      if (isWall(x, y - 1)) {
        poly(
          cx,
          cy - th / 2,
          cx + tw / 2,
          cy,
          cx + tw * 0.34,
          cy + th * 0.16,
          cx - tw * 0.16,
          cy - th * 0.34
        );
        ctx.fill();
      }
      if (isWall(x - 1, y)) {
        poly(
          cx,
          cy - th / 2,
          cx - tw / 2,
          cy,
          cx - tw * 0.34,
          cy + th * 0.16,
          cx + tw * 0.16,
          cy - th * 0.34
        );
        ctx.fill();
      }

      if (theme === 'neon') {
        // A lit grid, brighter where the lantern reaches.
        ctx.strokeStyle = rgba(accentOf(region), (0.08 + 0.32 * near) * age);
        ctx.lineWidth = 1;
        diamond(cx, cy, tw * 0.92, th * 0.92);
        ctx.stroke();
      }

      const flora = FLORA[region] as Flora;
      if (flora.floor === 'grass' && !walked && g > 0.4) {
        // Tufts of grass, and now and then a small flower.
        ctx.strokeStyle = mix(BLACK, [92, 150, 80], Math.min(1, 0.3 + lit));
        ctx.lineWidth = Math.max(1, tw * 0.02);
        ctx.beginPath();
        for (let n = 0; n < 3; n++) {
          const gx = cx + (grain(i + n * 5) - 0.5) * tw * 0.5;
          const gy = cy + (grain(i + n * 9) - 0.5) * th * 0.5;
          ctx.moveTo(gx - tw * 0.03, gy);
          ctx.lineTo(gx - tw * 0.05, gy - th * 0.22);
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + tw * 0.01, gy - th * 0.3);
          ctx.moveTo(gx + tw * 0.03, gy);
          ctx.lineTo(gx + tw * 0.06, gy - th * 0.2);
        }
        ctx.stroke();
        if (g > 0.9) {
          ctx.fillStyle = mix(
            BLACK,
            tint(accentOf(region), WHITE, 0.3),
            Math.min(1, 0.4 + lit)
          );
          ellipse(cx + tw * 0.12, cy - th * 0.1, tw * 0.03, tw * 0.025);
          ctx.fill();
        }
      } else if (flora.floor === 'pool' && g > 0.5 && !walked) {
        // Still water that picks up the lantern.
        const accent = accentOf(region);
        ellipse(cx, cy, tw * 0.3, th * 0.3);
        ctx.fillStyle = mix(
          BLACK,
          tint([30, 60, 96], accent, 0.35),
          Math.min(1, 0.35 + lit)
        );
        ctx.fill();
        const ripple = (ambientTime / 1800 + g * 5) % 1;
        ctx.strokeStyle = rgba(
          tint([190, 220, 255], accent, 0.3),
          (1 - ripple) * 0.35 * lit
        );
        ellipse(cx, cy, tw * 0.28 * ripple, th * 0.28 * ripple);
        ctx.stroke();
        if (near > 0.15) {
          ctx.fillStyle = `rgba(255,200,120,${near * 0.5})`;
          ellipse(
            cx + Math.sign(drawX - drawY - (x - y)) * tw * 0.08,
            cy - th * 0.04,
            tw * 0.09,
            th * 0.05
          );
          ctx.fill();
        }
      } else if (g > 0.74) {
        // A crack or a pebble, so the ground is not flat colour.
        ctx.strokeStyle = `rgba(0,0,0,${0.28 * age})`;
        ctx.beginPath();
        ctx.moveTo(cx - tw * 0.18, cy + (g - 0.87) * th);
        ctx.lineTo(cx - tw * 0.02, cy + (g - 0.8) * th * 0.6);
        ctx.lineTo(cx + tw * 0.14, cy + (0.9 - g) * th * 0.8);
        ctx.stroke();
      }

      if (walked) {
        // Trails are threads of ember light, brightest where you lit them yourself.
        const accent = accentOf(region);
        const own = mine.has(i);
        const glow = (own ? 1 : fresh.has(i) ? 0.7 : 0.42) * age;
        const neon = theme === 'neon';
        ctx.strokeStyle = rgba(
          accent,
          glow * (neon ? 0.55 + 0.3 * near : 0.2 + 0.25 * near)
        );
        ctx.lineWidth = Math.max(1, tw * (neon ? 0.04 : 0.028));
        if (isTrod(x + 1, y)) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(isoX(x + 1, y), isoY(x + 1, y));
          ctx.stroke();
        }
        if (isTrod(x, y + 1)) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(isoX(x, y + 1), isoY(x, y + 1));
          ctx.stroke();
        }
        const pulse = 0.75 + 0.25 * Math.sin(ambientTime / 600 + g * 6.28);
        const r = tw * (own ? 0.06 : 0.04);
        ctx.fillStyle = rgba(accent, glow * 0.2 * pulse);
        ellipse(cx, cy, r * 2.8, r * 1.4);
        ctx.fill();
        ctx.fillStyle = rgba(
          own ? tint(accent, WHITE, 0.35) : accent,
          glow * pulse
        );
        ellipse(cx, cy, r, r * 0.55);
        ctx.fill();
      }
    }
  }

  // Route preview: where a click would take you and what it would cost.
  if (hover && !busy) {
    const steps = hover.path;
    steps.forEach((i, n) => {
      const cx = isoX(idxX(i), idxY(i));
      const cy = isoY(idxX(i), idxY(i));
      const dark = !trod.has(i);
      const last = n === steps.length - 1;
      if (last) {
        ctx.strokeStyle = `rgba(255,214,150,${
          0.55 + 0.25 * Math.sin(ambientTime / 200)
        })`;
        ctx.lineWidth = 1.5;
        diamond(cx, cy, tw * 0.86, th * 0.86);
        ctx.stroke();
      } else {
        ctx.fillStyle = dark
          ? 'rgba(255,214,150,0.8)'
          : 'rgba(236,229,211,0.4)';
        ellipse(cx, cy, tw * 0.04, th * 0.04);
        ctx.fill();
      }
    });
  }

  // First visit: point at a dark tile right next to the explorer.
  if (
    session.walkLessons.dark &&
    !burnedToday &&
    session.loggedIn &&
    !busy &&
    light > 0
  ) {
    for (const [dx, dy] of NEIGHBOURS) {
      const x = idxX(pos) + dx;
      const y = idxY(pos) + dy;
      if (x < 0 || y < 0 || x >= CAVE_W || y >= CAVE_H) continue;
      if (kind.get(toIdx(x, y)) !== FLOOR) continue;
      const beat = (ambientTime / 900) % 1;
      ctx.strokeStyle = `rgba(255,214,150,${(1 - beat) * 0.8})`;
      ctx.lineWidth = 1.5;
      diamond(
        isoX(x, y),
        isoY(x, y),
        tw * (0.5 + beat * 0.4),
        th * (0.5 + beat * 0.4)
      );
      ctx.stroke();
    }
  }

  // Rings spreading over the floor from pickups.
  for (let n = rings.length - 1; n >= 0; n--) {
    const ring = rings[n] as Ring;
    const t = (frameTime - ring.born) / (ring.big ? 1100 : 600);
    if (reduced || t >= 1) {
      rings.splice(n, 1);
      continue;
    }
    const size = (ring.big ? 4.2 : 1.6) * ease(t);
    ctx.strokeStyle = rgba(ring.color, (1 - t) * 0.8);
    ctx.lineWidth = ring.big ? 3 : 2;
    ellipse(
      isoX(ring.x, ring.y),
      isoY(ring.x, ring.y),
      tw * 0.5 * size,
      th * 0.5 * size
    );
    ctx.stroke();
  }

  // ---- Pass 2: walls and everything standing up, back to front.
  const wall = (x: number, y: number, i: number): void => {
    const age = ageOf(i);
    const g = grain(i);
    const g2 = grain(i + 9173);
    const near = lightAt(i, x, y);
    const region = regionOf(i);
    const pal = ROCK[region] ?? (ROCK[0] as Palette);
    const accent = accentOf(region);
    const flora = FLORA[region] as Flora;
    const lit = (0.4 + 0.66 * near) * (0.35 + 0.65 * age);
    // Rock standing in front of a walkable tile is kept low, so corridors stay in view.
    const front =
      isFloor(x - 1, y) || isFloor(x, y - 1) || isFloor(x - 1, y - 1);
    const h =
      wh *
      (front ? 0.3 + g * 0.14 : 0.8 + g * 0.34 + (g2 > 0.9 ? 0.5 : 0)) *
      ease(age);
    const cx = isoX(x, y);
    const cy = isoY(x, y);

    // Rock between the explorer and the camera turns see-through.
    const ahead = x + y - (drawX + drawY);
    const side = Math.abs(x - y - (drawX - drawY));
    const alpha = !front && ahead > 0.5 && ahead < 3.6 && side < 2.2 ? 0.26 : 1;
    ctx.globalAlpha = alpha;

    // South face, lower left. Brighter when the lantern is on that side.
    const southLit = Math.min(1, lit * 0.78 + (drawY > y ? 0.5 * near : 0));
    poly(
      cx - tw / 2,
      cy - h,
      cx,
      cy + th / 2 - h,
      cx,
      cy + th / 2,
      cx - tw / 2,
      cy
    );
    ctx.fillStyle = mix(BLACK, pal.left, southLit);
    ctx.fill();
    // East face, lower right.
    const eastLit = Math.min(1, lit * 0.86 + (drawX > x ? 0.5 * near : 0));
    poly(
      cx,
      cy + th / 2 - h,
      cx + tw / 2,
      cy - h,
      cx + tw / 2,
      cy,
      cx,
      cy + th / 2
    );
    ctx.fillStyle = mix(BLACK, pal.right, eastLit);
    ctx.fill();

    // Strata lines and a darker foot give the faces some weight.
    ctx.strokeStyle = `rgba(0,0,0,${0.22 * age})`;
    ctx.lineWidth = 1;
    for (const f of [0.34 + g * 0.1, 0.68 + g2 * 0.1]) {
      ctx.beginPath();
      ctx.moveTo(cx - tw / 2, cy - h * f);
      ctx.lineTo(cx, cy + th / 2 - h * f);
      ctx.lineTo(cx + tw / 2, cy - h * f);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    poly(
      cx - tw / 2,
      cy - h * 0.22,
      cx,
      cy + th / 2 - h * 0.22,
      cx + tw / 2,
      cy - h * 0.22,
      cx + tw / 2,
      cy,
      cx,
      cy + th / 2,
      cx - tw / 2,
      cy
    );
    ctx.fill();

    // Server racks: rows of lights on both faces, some blinking.
    if (theme === 'neon' && h > wh * 0.25) {
      for (const south of [true, false]) {
        ctx.save();
        if (south) ctx.transform(tw / 2, th / 2, 0, -h, cx - tw / 2, cy);
        else ctx.transform(tw / 2, -th / 2, 0, -h, cx, cy + th / 2);
        const rows = Math.max(1, Math.round(h / (th * 0.42)));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < 3; c++) {
            const k = grain(i * 7 + c * 13 + r * 31 + (south ? 0 : 5));
            if (k < 0.45) continue;
            const blink =
              k > 0.9
                ? Math.sin(ambientTime / (260 + k * 500) + k * 40) > 0
                  ? 1
                  : 0.15
                : 1;
            ctx.fillStyle = rgba(
              k > 0.8 ? WHITE : accent,
              alpha * blink * (0.35 + 0.45 * k)
            );
            ctx.fillRect(
              0.12 + c * 0.28,
              (r + 0.35) / (rows + 0.2),
              0.16,
              0.32 / (rows + 0.2)
            );
          }
        }
        ctx.restore();
      }
    }

    // Paintings left on the rock by whoever was here before.
    if (flora.glyphs && g > 0.45 && !front) {
      const south = g2 < 0.5;
      ctx.save();
      if (south) ctx.transform(tw / 2, th / 2, 0, -h, cx - tw / 2, cy);
      else ctx.transform(tw / 2, -th / 2, 0, -h, cx, cy + th / 2);
      const paint =
        theme === 'neon'
          ? accent
          : theme === 'forest'
          ? [214, 196, 150]
          : [226, 150, 84];
      ctx.strokeStyle = rgba(
        paint,
        alpha *
          Math.min(
            1,
            (theme === 'neon' ? 0.7 : 0.28) + (south ? southLit : eastLit)
          )
      );
      ctx.lineWidth = theme === 'neon' ? 0.08 : 0.055;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const shape = Math.floor(g * 40) % 4;
      if (shape === 0) {
        // Spiral.
        for (let a = 0; a < 11; a += 0.4) {
          const r = 0.02 + a * 0.018;
          ctx.lineTo(0.5 + Math.cos(a) * r, 0.52 + Math.sin(a) * r * 1.2);
        }
      } else if (shape === 1) {
        // Sun.
        ctx.arc(0.5, 0.55, 0.11, 0, Math.PI * 2);
        for (let a = 0; a < 6.2; a += Math.PI / 4) {
          ctx.moveTo(0.5 + Math.cos(a) * 0.17, 0.55 + Math.sin(a) * 0.17);
          ctx.lineTo(0.5 + Math.cos(a) * 0.25, 0.55 + Math.sin(a) * 0.25);
        }
      } else if (shape === 2) {
        // A walker with a lantern.
        ctx.arc(0.45, 0.72, 0.06, 0, Math.PI * 2);
        ctx.moveTo(0.45, 0.66);
        ctx.lineTo(0.45, 0.42);
        ctx.lineTo(0.36, 0.26);
        ctx.moveTo(0.45, 0.42);
        ctx.lineTo(0.54, 0.26);
        ctx.moveTo(0.45, 0.58);
        ctx.lineTo(0.62, 0.6);
        ctx.lineTo(0.62, 0.5);
      } else {
        // A beast.
        ctx.moveTo(0.28, 0.3);
        ctx.lineTo(0.3, 0.52);
        ctx.lineTo(0.66, 0.54);
        ctx.lineTo(0.68, 0.3);
        ctx.moveTo(0.66, 0.54);
        ctx.lineTo(0.76, 0.68);
        ctx.lineTo(0.7, 0.78);
        ctx.moveTo(0.76, 0.68);
        ctx.lineTo(0.84, 0.76);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Top, with a lighter inner facet.
    diamond(cx, cy - h, tw, th);
    ctx.fillStyle = mix(BLACK, pal.top, Math.min(1, lit) * (0.8 + g * 0.2));
    ctx.fill();
    diamond(
      cx + (g - 0.5) * tw * 0.12,
      cy - h - th * 0.04,
      tw * 0.56,
      th * 0.56
    );
    ctx.fillStyle = `rgba(255,255,255,${0.035 + 0.06 * near})`;
    ctx.fill();

    // Neon blocks keep a glowing edge of their own, lit or not.
    if (theme === 'neon') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(accent, (0.35 + 0.4 * near) * age * alpha);
      ctx.lineWidth = Math.max(1, tw * 0.025);
      ctx.beginPath();
      ctx.moveTo(cx - tw / 2, cy - h);
      ctx.lineTo(cx, cy + th / 2 - h);
      ctx.lineTo(cx + tw / 2, cy - h);
      ctx.moveTo(cx, cy + th / 2 - h);
      ctx.lineTo(cx, cy + th / 2);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    // Warm rim along the front edges of the top.
    if (near > 0.05) {
      ctx.strokeStyle = `rgba(255,196,130,${0.36 * near * age})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - tw / 2, cy - h);
      ctx.lineTo(cx, cy + th / 2 - h);
      ctx.lineTo(cx + tw / 2, cy - h);
      ctx.stroke();
    }

    const leafy = flora.top === 'tree' || flora.top === 'pine';
    if (leafy && age > 0.5 && front && g > 0.45) {
      // A low bush on walls that edge the path.
      ctx.fillStyle = mix(
        BLACK,
        tint([40, 84, 44], accent, 0.12),
        Math.min(1, lit * 1.1)
      );
      ellipse(
        cx + (g2 - 0.5) * tw * 0.3,
        cy - h - th * 0.12,
        tw * 0.2,
        th * 0.3
      );
      ctx.fill();
    }
    if (leafy && age > 0.6 && !front && g > 0.25) {
      const tx = cx + (g2 - 0.5) * tw * 0.2;
      const ty = cy - h + th * 0.05;
      const leaf = tint([38, 86, 44], accent, 0.12);
      const sunny = Math.min(1, lit * 1.25);
      // Trunk.
      ctx.fillStyle = mix(BLACK, [70, 50, 34], sunny);
      ctx.fillRect(tx - tw * 0.03, ty - th * 0.6, tw * 0.06, th * 0.6);
      if (flora.top === 'pine' || g2 > 0.8) {
        for (let n = 0; n < 3; n++) {
          const w = tw * (0.3 - n * 0.07);
          const base = ty - th * (0.45 + n * 0.55);
          poly(tx - w, base, tx, base - th * 0.9, tx + w, base);
          ctx.fillStyle = mix(BLACK, leaf, sunny * (0.75 + n * 0.08));
          ctx.fill();
          poly(tx, base, tx, base - th * 0.9, tx + w, base);
          ctx.fillStyle = mix(
            BLACK,
            tint(leaf, WHITE, 0.08),
            Math.min(1, sunny * (0.85 + n * 0.08))
          );
          ctx.fill();
        }
      } else {
        const r = tw * (0.17 + g * 0.06);
        const blobs: [number, number, number, number][] = [
          [-0.45, -1.2, 0.85, 0.7],
          [0.45, -1.15, 0.8, 0.78],
          [0, -1.75, 1, 0.9],
        ];
        for (const [bx, by, br, shade] of blobs) {
          ctx.fillStyle = mix(BLACK, leaf, sunny * shade);
          ellipse(tx + bx * r, ty + by * r, br * r, br * r * 0.9);
          ctx.fill();
        }
        ctx.fillStyle = mix(BLACK, tint(leaf, WHITE, 0.15), sunny * 0.9);
        ellipse(tx + r * 0.25, ty - r * 2.05, r * 0.45, r * 0.32);
        ctx.fill();
      }
    }
    if (flora.top === 'antenna' && age > 0.6 && !front && g > 0.72) {
      const tx = cx + (g2 - 0.5) * tw * 0.3;
      const ty = cy - h;
      const mast = tw * (0.3 + g2 * 0.3);
      ctx.strokeStyle = mix(BLACK, [90, 90, 120], Math.min(1, lit + 0.2));
      ctx.lineWidth = Math.max(1, tw * 0.02);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx, ty - mast);
      ctx.moveTo(tx - tw * 0.06, ty - mast * 0.6);
      ctx.lineTo(tx + tw * 0.06, ty - mast * 0.6);
      ctx.stroke();
      const on = Math.sin(ambientTime / 500 + g * 30) > -0.3;
      if (on) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba(accent, 0.25 * alpha);
        ellipse(tx, ty - mast, tw * 0.09, tw * 0.09);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = rgba(tint(accent, WHITE, 0.5), alpha);
        ellipse(tx, ty - mast, tw * 0.025, tw * 0.025);
        ctx.fill();
      }
    }
    if (age > 0.6 && g > 0.76 && !front && !leafy && flora.top !== 'antenna') {
      const tx = cx + (g2 - 0.5) * tw * 0.3;
      const ty = cy - h + (g - 0.8) * th * 0.5;
      if (flora.top === 'crystal') {
        // Shards that hold a little light of their own, even far from the lantern.
        const own = 0.55 + 0.25 * Math.sin(ambientTime / 700 + g * 30);
        const bright = Math.min(1, own + near);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba(accent, 0.1 * bright * alpha);
        ellipse(tx, ty - tw * 0.1, tw * 0.3, tw * 0.24);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        const shards = g > 0.9 ? 3 : 2;
        for (let n = 0; n < shards; n++) {
          const sx = tx + (n - (shards - 1) / 2) * tw * 0.11;
          const sh = tw * (0.16 + grain(i + n * 77) * 0.18);
          const sw = tw * 0.06;
          const lean = (n - (shards - 1) / 2) * tw * 0.07;
          poly(
            sx - sw,
            ty,
            sx - sw * 0.7 + lean * 0.4,
            ty - sh * 0.7,
            sx + lean,
            ty - sh,
            sx + sw * 0.8 + lean * 0.4,
            ty - sh * 0.62,
            sx + sw,
            ty
          );
          ctx.fillStyle = mix(BLACK, accent, 0.3 + 0.5 * bright);
          ctx.fill();
          poly(
            sx,
            ty,
            sx + lean,
            ty - sh,
            sx + sw * 0.8 + lean * 0.4,
            ty - sh * 0.62,
            sx + sw,
            ty
          );
          ctx.fillStyle = mix(accent, WHITE, 0.15 + 0.4 * bright);
          ctx.fill();
        }
      } else if (g > 0.84) {
        const sh = tw * (0.16 + g2 * 0.2);
        const sw = tw * 0.09;
        poly(tx - sw, ty, tx + sw * 0.2, ty - sh, tx + sw, ty);
        ctx.fillStyle = mix(BLACK, pal.left, Math.min(1, lit * 1.2));
        ctx.fill();
        poly(tx + sw * 0.1, ty + 1, tx + sw * 0.2, ty - sh, tx + sw, ty);
        ctx.fillStyle = mix(BLACK, pal.top, Math.min(1, lit * 1.1));
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  };

  const mushroom = (x: number, y: number, i: number): void => {
    const accent = accentOf(regionOf(i));
    const g = grain(i + 411);
    const near = floorLight.get(i) ?? 0;
    const cx = isoX(x, y) + (g > 0.5 ? 1 : -1) * tw * 0.26;
    const cy = isoY(x, y) - th * 0.02;
    const glow = 0.5 + 0.2 * Math.sin(ambientTime / 900 + g * 20);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(accent, 0.09 * glow);
    ellipse(cx, cy - tw * 0.08, tw * 0.2, tw * 0.16);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    for (let n = 0; n < 2; n++) {
      const mx = cx + (n === 0 ? 0 : tw * 0.07);
      const mh = tw * (n === 0 ? 0.13 : 0.08);
      const mw = tw * (n === 0 ? 0.075 : 0.05);
      ctx.fillStyle = mix(BLACK, [200, 196, 180], 0.35 + 0.5 * near);
      ctx.fillRect(mx - mw * 0.2, cy - mh, mw * 0.4, mh);
      ctx.fillStyle = mix(
        BLACK,
        accent,
        Math.min(1, 0.45 + glow * 0.3 + near * 0.4)
      );
      ctx.beginPath();
      ctx.ellipse(mx, cy - mh, mw, mw * 0.7, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    }
  };

  const flask = (x: number, y: number): void => {
    const cx = isoX(x, y);
    const cy = isoY(x, y);
    const s = tw * 0.085;
    const hoverY = Math.sin(ambientTime / 420 + x) * th * 0.05 - th * 0.08;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ellipse(cx, cy + th * 0.06, s * 1.5, s * 0.7);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(242,176,74,${
      0.14 + 0.06 * Math.sin(ambientTime / 300)
    })`;
    ellipse(cx, cy - s * 1.4 + hoverY, s * 3.4, s * 3.4);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#c47f2a';
    ctx.beginPath();
    ctx.roundRect(cx - s, cy - s * 2.4 + hoverY, s * 2, s * 2.4, s * 0.55);
    ctx.fill();
    ctx.fillStyle = '#f2b04a';
    ctx.beginPath();
    ctx.roundRect(cx - s, cy - s * 2.4 + hoverY, s * 1.2, s * 2.4, s * 0.55);
    ctx.fill();
    ctx.fillStyle = '#8a5a26';
    ctx.fillRect(cx - s * 0.4, cy - s * 3.3 + hoverY, s * 0.8, s * 1);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(cx - s * 0.6, cy - s * 2 + hoverY, s * 0.3, s * 1.2);
  };

  /** A lamp left on the floor: a small lantern with its giver and light. */
  /** A shade: a dark wisp with two pale eyes, gliding between tiles. */
  const shadeFigure = (x: number, y: number, seed: number): void => {
    const cx = isoX(x, y);
    const cy = isoY(x, y);
    const s = tw * 0.19;
    const sway = Math.sin(ambientTime / 380 + seed) * s * 0.15;
    const lift = th * 0.55 + Math.sin(ambientTime / 520 + seed) * th * 0.08;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ellipse(cx, cy + th * 0.05, s * 1.1, s * 0.45);
    ctx.fill();
    // A cold violet glow, so a shade stands out against the dark floor.
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(
      cx,
      cy - lift,
      0,
      cx,
      cy - lift,
      s * 3.2
    );
    halo.addColorStop(0, 'rgba(150,110,255,0.32)');
    halo.addColorStop(1, 'rgba(150,110,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - s * 3.2, cy - lift - s * 3.2, s * 6.4, s * 6.4);
    ctx.globalCompositeOperation = 'source-over';
    const body = ctx.createRadialGradient(
      cx,
      cy - lift,
      0,
      cx,
      cy - lift,
      s * 2
    );
    body.addColorStop(0, 'rgba(40,24,66,0.95)');
    body.addColorStop(0.6, 'rgba(60,36,96,0.7)');
    body.addColorStop(1, 'rgba(60,36,96,0)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - lift + s * 0.2);
    ctx.quadraticCurveTo(
      cx - s * 1.1,
      cy - lift - s * 1.4,
      cx,
      cy - lift - s * 1.6
    );
    ctx.quadraticCurveTo(
      cx + s * 1.1,
      cy - lift - s * 1.4,
      cx + s,
      cy - lift + s * 0.2
    );
    ctx.quadraticCurveTo(
      cx + s * 0.5 + sway,
      cy - lift + s * 1.1,
      cx,
      cy - lift + s * 0.6
    );
    ctx.quadraticCurveTo(
      cx - s * 0.5 + sway,
      cy - lift + s * 1.1,
      cx - s,
      cy - lift + s * 0.2
    );
    ctx.fill();
    ctx.fillStyle = '#d9ccff';
    ctx.shadowColor = '#b9a3ff';
    ctx.shadowBlur = 6;
    ellipse(cx - s * 0.32, cy - lift - s * 0.7, s * 0.13, s * 0.18);
    ctx.fill();
    ellipse(cx + s * 0.32, cy - lift - s * 0.7, s * 0.13, s * 0.18);
    ctx.fill();
    ctx.shadowBlur = 0;
  };

  const lampAt = (l: LampView): void => {
    const x = idxX(l.idx);
    const y = idxY(l.idx);
    const cx = isoX(x, y);
    const cy = isoY(x, y);
    const s = tw * 0.09;
    const flicker = 0.75 + 0.25 * Math.sin(ambientTime / 140 + x * 3);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ellipse(cx, cy + th * 0.05, s * 1.6, s * 0.7);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(
      cx,
      cy - s * 2,
      0,
      cx,
      cy - s * 2,
      s * 6
    );
    glow.addColorStop(0, `rgba(255,190,90,${0.45 * flicker})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - s * 6, cy - s * 8, s * 12, s * 12);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#1b1410';
    ctx.beginPath();
    ctx.roundRect(cx - s, cy - s * 2.6, s * 2, s * 2.4, s * 0.4);
    ctx.fill();
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = Math.max(1.5, s * 0.25);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,214,140,${flicker})`;
    ellipse(cx, cy - s * 1.4, s * 0.55, s * 0.75);
    ctx.fill();
    label(`u/${l.by} · ${l.light}`, cx, cy - s * 4, 0.85);
  };

  const relic = (r: RelicView): void => {
    const x = idxX(r.idx);
    const y = idxY(r.idx);
    const cx = isoX(x, y);
    const cy = isoY(x, y);
    const a = r.echo ? ECHO : accentOf(r.region);
    const pulse = r.foundBy ? 0 : 0.5 + 0.5 * Math.sin(ambientTime / 320);
    const s = tw * (r.echo ? 0.09 : 0.13);
    const lift = th * 0.9 + Math.sin(ambientTime / 520) * th * 0.12;
    ctx.strokeStyle = rgba(a, 0.25 + 0.5 * pulse);
    ctx.lineWidth = 1.5;
    ellipse(cx, cy, tw * (0.28 + pulse * 0.1), th * (0.28 + pulse * 0.1));
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ellipse(cx, cy, s * 0.8, s * 0.4);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(
      cx,
      cy - lift,
      0,
      cx,
      cy - lift,
      s * 3.6
    );
    halo.addColorStop(0, rgba(a, 0.5));
    halo.addColorStop(1, rgba(a, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(cx - s * 3.6, cy - lift - s * 3.6, s * 7.2, s * 7.2);
    // A beam, so an unfound relic can be spotted from across a chamber.
    if (!r.foundBy) {
      const beam = ctx.createLinearGradient(
        0,
        cy - lift,
        0,
        cy - lift - wh * 2.6
      );
      beam.addColorStop(0, rgba(a, 0.3 + 0.15 * pulse));
      beam.addColorStop(1, rgba(a, 0));
      ctx.fillStyle = beam;
      ctx.fillRect(cx - s * 0.35, cy - lift - wh * 2.6, s * 0.7, wh * 2.6);
    }
    ctx.globalCompositeOperation = 'source-over';
    // A slowly turning crystal: the two visible halves catch light differently.
    const spin = Math.cos(ambientTime / 700) * 0.75;
    const top = cy - lift - s * 1.3;
    const bottom = cy - lift + s * 1.3;
    const mid = cy - lift;
    poly(cx, top, cx - s * 0.8, mid, cx, bottom, cx + spin * s * 0.8, mid);
    ctx.fillStyle = mix(BLACK, a, 0.62);
    ctx.fill();
    poly(cx, top, cx + spin * s * 0.8, mid, cx, bottom, cx + s * 0.8, mid);
    ctx.fillStyle = mix(a, WHITE, 0.25);
    ctx.fill();
  };

  const label = (
    text: string,
    cx: number,
    cy: number,
    alpha: number,
    italic = false
  ): void => {
    const size = Math.round(Math.max(11, tw * 0.16));
    ctx.font = italic
      ? `italic ${size + 1}px Georgia, serif`
      : `500 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = `rgba(8,10,16,${0.82 * alpha})`;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - size - 3, w, size + 9, (size + 9) / 2);
    ctx.fill();
    ctx.fillStyle = `rgba(236,229,211,${alpha})`;
    ctx.fillText(text, cx, cy);
  };

  const signpost = (s: SignView): void => {
    const x = idxX(s.idx);
    const y = idxY(s.idx);
    const cx = isoX(x, y) - tw * 0.2;
    const cy = isoY(x, y) - th * 0.05;
    const near = floorLight.get(s.idx) ?? 0;
    const wood = mix(BLACK, [150, 112, 70], Math.min(1, 0.45 + near * 0.7));
    const woodDark = mix(BLACK, [96, 70, 44], Math.min(1, 0.45 + near * 0.7));
    const u = tw * 0.5;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ellipse(cx, cy, u * 0.16, u * 0.07);
    ctx.fill();
    ctx.fillStyle = woodDark;
    ctx.fillRect(cx - u * 0.04, cy - u * 0.74, u * 0.08, u * 0.74);
    poly(
      cx - u * 0.3,
      cy - u * 0.7,
      cx + u * 0.26,
      cy - u * 0.76,
      cx + u * 0.38,
      cy - u * 0.6,
      cx + u * 0.26,
      cy - u * 0.46,
      cx - u * 0.3,
      cy - u * 0.4
    );
    ctx.fillStyle = s.mine
      ? mix(BLACK, [190, 140, 80], Math.min(1, 0.5 + near * 0.7))
      : wood;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.2, cy - u * 0.6);
    ctx.lineTo(cx + u * 0.2, cy - u * 0.64);
    ctx.moveTo(cx - u * 0.2, cy - u * 0.5);
    ctx.lineTo(cx + u * 0.1, cy - u * 0.53);
    ctx.stroke();
    if (s.kindles > 0) {
      // A sign that people have thanked keeps a small flame.
      const fy = cy - u * 0.82;
      const size =
        u *
        Math.min(0.2, 0.09 + s.kindles * 0.025) *
        (0.9 + 0.1 * Math.sin(ambientTime / 110 + x));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,170,70,0.25)';
      ellipse(cx, fy - size * 0.4, size * 2.4, size * 2.4);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.6, fy);
      ctx.quadraticCurveTo(
        cx - size * 0.8,
        fy - size,
        cx + Math.sin(ambientTime / 200 + x) * size * 0.3,
        fy - size * 1.9
      );
      ctx.quadraticCurveTo(cx + size * 0.8, fy - size, cx + size * 0.6, fy);
      ctx.closePath();
      ctx.fill();
    }
    const dist = Math.hypot(x - drawX, y - drawY);
    // The sign beside the explorer is read out in the card instead.
    if (dist > 1.1 && dist < 3 && !busy) {
      label(
        `"${SIGN_PHRASES[s.phrase] ?? '...'}"`,
        cx,
        cy - u * 1.06,
        Math.min(1, (3 - dist) * 1.2),
        true
      );
    }
  };

  const wanderer = (o: OtherView): void => {
    const x = idxX(o.pos);
    const y = idxY(o.pos);
    const cx = isoX(x, y) + tw * 0.12;
    const cy = isoY(x, y) + th * 0.08;
    const u = tw * 0.5;
    const sway = Math.sin(ambientTime / 800 + x * 3) * u * 0.02;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ellipse(cx, cy, tw * 0.13, th * 0.13);
    ctx.fill();
    const img = avatarImage(o.avatar);
    if (img) {
      // Their Snoovatar, standing on the tile, lit cool by their own lantern.
      const h = u * 1.35;
      const w = (h * img.naturalWidth) / img.naturalHeight;
      ctx.globalAlpha = 0.95;
      ctx.drawImage(img, cx - w / 2 + sway, cy - h * 0.97, w, h);
    } else {
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#2a3148';
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.2, cy);
      ctx.quadraticCurveTo(
        cx - u * 0.22 + sway,
        cy - u * 0.5,
        cx + sway,
        cy - u * 0.64
      );
      ctx.quadraticCurveTo(
        cx + u * 0.22 + sway,
        cy - u * 0.5,
        cx + u * 0.2,
        cy
      );
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#343c56';
      ellipse(cx + sway, cy - u * 0.7, u * 0.14, u * 0.14);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Their lantern burns a cooler colour than yours.
    const lx = cx - u * 0.3;
    const ly = cy - u * 0.34;
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, tw * 0.5);
    halo.addColorStop(
      0,
      `rgba(150,200,255,${0.3 + 0.06 * Math.sin(ambientTime / 240 + x)})`
    );
    halo.addColorStop(1, 'rgba(150,200,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(lx - tw * 0.5, ly - tw * 0.5, tw, tw);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#d8ecff';
    ellipse(lx, ly, u * 0.06, u * 0.07);
    ctx.fill();
    const dist = Math.hypot(x - drawX, y - drawY);
    const labelY = cy - u * (img ? 1.5 : 1.02);
    if (dist < 2.6)
      label(`u/${o.name}`, cx, labelY, Math.min(1, (2.6 - dist) * 1.2));
  };

  let lampX = 0;
  let lampY = 0;
  const explorer = (): void => {
    const fx = isoX(drawX, drawY);
    const fy = isoY(drawX, drawY);
    const py = fy - bob;
    const u = tw * 0.62;
    const f = facing;

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ellipse(fx, fy + th * 0.02, tw * 0.17, th * 0.17);
    ctx.fill();

    // Boots, stepping while walking.
    ctx.fillStyle = '#12151f';
    ellipse(
      fx - u * 0.08 + stride * u * 0.06,
      fy - Math.max(0, stride) * u * 0.05,
      u * 0.07,
      u * 0.04
    );
    ctx.fill();
    ellipse(
      fx + u * 0.08 - stride * u * 0.06,
      fy - Math.max(0, -stride) * u * 0.05,
      u * 0.07,
      u * 0.04
    );
    ctx.fill();

    // Cloak, lit from the lantern side.
    const cloak = ctx.createLinearGradient(
      fx - f * u * 0.24,
      0,
      fx + f * u * 0.24,
      0
    );
    cloak.addColorStop(0, '#171b28');
    cloak.addColorStop(1, light > 0 ? '#4a3a34' : '#252a3a');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(fx - u * 0.21, py - u * 0.03);
    ctx.quadraticCurveTo(fx - u * 0.25, py - u * 0.5, fx, py - u * 0.66);
    ctx.quadraticCurveTo(
      fx + u * 0.25,
      py - u * 0.5,
      fx + u * 0.21,
      py - u * 0.03
    );
    ctx.quadraticCurveTo(fx, py + u * 0.05, fx - u * 0.21, py - u * 0.03);
    ctx.fill();
    if (light > 0) {
      ctx.strokeStyle = 'rgba(255,176,90,0.6)';
      ctx.lineWidth = Math.max(1.2, u * 0.035);
      ctx.beginPath();
      ctx.moveTo(fx + f * u * 0.21, py - u * 0.03);
      ctx.quadraticCurveTo(fx + f * u * 0.25, py - u * 0.5, fx, py - u * 0.66);
      ctx.stroke();
    }
    // Scarf.
    ctx.fillStyle = '#b5553c';
    ctx.beginPath();
    ctx.ellipse(fx, py - u * 0.58, u * 0.13, u * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    poly(
      fx - f * u * 0.08,
      py - u * 0.58,
      fx - f * u * (0.24 + stride * 0.03),
      py - u * 0.44,
      fx - f * u * 0.16,
      py - u * 0.42
    );
    ctx.fill();
    // Hood.
    ctx.fillStyle = '#2a3043';
    ellipse(fx, py - u * 0.74, u * 0.15, u * 0.15);
    ctx.fill();
    ctx.fillStyle = '#0b0d14';
    ellipse(fx + f * u * 0.05, py - u * 0.72, u * 0.085, u * 0.095);
    ctx.fill();
    if (light > 0) {
      ctx.fillStyle = 'rgba(255,214,150,0.9)';
      ellipse(fx + f * u * 0.085, py - u * 0.73, u * 0.016, u * 0.02);
      ctx.fill();
    }

    // Arm and lantern, held out to the side the explorer is walking.
    lampX = fx + f * u * 0.32;
    lampY = py - u * 0.34 + Math.sin(ambientTime / 380) * u * 0.012;
    ctx.strokeStyle = '#1a1e2a';
    ctx.lineWidth = Math.max(2, u * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx + f * u * 0.1, py - u * 0.45);
    ctx.lineTo(lampX, lampY - u * 0.22);
    ctx.stroke();
    ctx.lineCap = 'butt';

    const k = u * 0.8;
    const lean = hint.dir === null ? [0, 0] : HINT_VECTORS[hint.dir] ?? [0, 0];
    // Grid direction to screen direction.
    let lx = (lean[0] as number) - (lean[1] as number);
    let ly = ((lean[0] as number) + (lean[1] as number)) / 2;
    const len = Math.hypot(lx, ly) || 1;
    lx /= len;
    ly /= len;
    const sway = Math.sin(ambientTime / 210) * 0.08;
    const pull = hint.near ? 0.5 : 0.32;
    const tipX = lampX + (lx * pull + sway) * k;
    const tipY = lampY - k * 0.42 + ly * pull * k * 0.6;
    ctx.fillStyle = '#1b1410';
    ctx.beginPath();
    ctx.roundRect(
      lampX - k * 0.17,
      lampY - k * 0.02,
      k * 0.34,
      k * 0.3,
      k * 0.07
    );
    ctx.fill();
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = Math.max(1.5, k * 0.05);
    ctx.stroke();
    if (light > 0) {
      const w = k * 0.15;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(lampX - w, lampY + k * 0.02);
      ctx.quadraticCurveTo(lampX - w * 1.3, lampY - k * 0.2, tipX, tipY);
      ctx.quadraticCurveTo(
        lampX + w * 1.3,
        lampY - k * 0.2,
        lampX + w,
        lampY + k * 0.02
      );
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff1c4';
      ellipse(lampX, lampY - k * 0.04, w * 0.6, w * 0.6);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(236,229,211,0.5)';
      ellipse(lampX, lampY - k * 0.06, k * 0.05, k * 0.05);
      ctx.fill();
    }
  };

  // Shades show only on tiles the explorer can see, gliding on the server's clock.
  const shadesAt = new Map<number, { x: number; y: number; seed: number }[]>();
  const shadeClock = Date.now() + clockSkew;
  shades.forEach((shade, n) => {
    const { a, b, frac } = shadePose(shade, shadeClock);
    if (kind.get(a) !== FLOOR || kind.get(b) !== FLOOR) return;
    const t = Math.min(1, frac * 1.6);
    const list = shadesAt.get(a) ?? [];
    list.push({
      x: idxX(a) + (idxX(b) - idxX(a)) * t,
      y: idxY(a) + (idxY(b) - idxY(a)) * t,
      seed: n * 1.7,
    });
    shadesAt.set(a, list);
  });

  const othersAt = new Map<number, OtherView>();
  for (const o of others) if (o.pos !== pos) othersAt.set(o.pos, o);

  const playerDepth = Math.round(drawX + drawY);
  let drewExplorer = false;
  for (let d = x0 + y0; d <= x1 + y1; d++) {
    for (let x = Math.max(x0, d - y1); x <= Math.min(x1, d - y0); x++) {
      const y = d - x;
      const i = toIdx(x, y);
      const k = kind.get(i);
      if (k === WALL) wall(x, y, i);
      else if (k === FLOOR) {
        const flora = FLORA[regionOf(i)] as Flora;
        const taken = flasks.has(i) || relics.has(i) || signs.has(i);
        if (
          flora.floor === 'mushroom' &&
          !taken &&
          grain(i + 411) > 0.84 &&
          ageOf(i) > 0.5
        )
          mushroom(x, y, i);
        const s = signs.get(i);
        if (s) signpost(s);
        if (flasks.has(i)) flask(x, y);
        const r = relics.get(i);
        if (r) relic(r);
        for (const sh of shadesAt.get(i) ?? [])
          shadeFigure(sh.x, sh.y, sh.seed);
        const l = lamps.get(i);
        if (l && l.idx !== pos) lampAt(l);
        const o = othersAt.get(i);
        if (o) wanderer(o);
      }
    }
    if (d === playerDepth) {
      explorer();
      drewExplorer = true;
    }
  }
  if (!drewExplorer) explorer();

  // The route's cost, drawn over the rock so it is never hidden.
  if (hover && !busy) {
    const steps = hover.path;
    const end = steps[steps.length - 1];
    if (end !== undefined) {
      const spend = hover.cost === 0 ? 'free' : `−${hover.cost} light`;
      const label = hover.gained
        ? `${spend} · +${hover.gained} from oil`
        : spend;
      ctx.font = `600 ${Math.round(
        Math.max(11, tw * 0.17)
      )}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(6,8,13,0.85)';
      const lx = isoX(idxX(end), idxY(end));
      const ly = isoY(idxX(end), idxY(end)) - th * 0.75;
      ctx.strokeText(label, lx, ly);
      ctx.fillStyle = hover.cost === 0 ? 'rgba(236,229,211,0.9)' : '#ffd28a';
      ctx.fillText(label, lx, ly);
    }
  }

  // First visit: point at one dark tile next to the explorer, leaning toward the relic.
  const firstStep = firstStepTile();
  if (firstStep !== null && !hover) {
    const fx = isoX(idxX(firstStep), idxY(firstStep));
    const fy = isoY(idxX(firstStep), idxY(firstStep));
    const pulse = 0.5 + 0.5 * Math.sin(ambientTime / 260);
    ctx.strokeStyle = `rgba(255,214,150,${0.55 + 0.4 * pulse})`;
    ctx.lineWidth = 2;
    diamond(fx, fy, tw * (0.8 + 0.12 * pulse), th * (0.8 + 0.12 * pulse));
    ctx.stroke();
    const ay =
      fy - th * 0.9 - Math.abs(Math.sin(ambientTime / 320)) * th * 0.35;
    ctx.fillStyle = '#ffd28a';
    ctx.beginPath();
    ctx.moveTo(fx, ay);
    ctx.lineTo(fx - tw * 0.1, ay - th * 0.32);
    ctx.lineTo(fx + tw * 0.1, ay - th * 0.32);
    ctx.closePath();
    ctx.fill();
    label('tap to light it', fx, ay - th * 0.5, 0.95);
  }

  // Tomorrow's gate: rubble across the shaft at the bottom of the open cave.
  if (session.dayIdx < REGION_COUNT - 1) {
    const gateY = (session.dayIdx + 1) * REGION_H;
    if (gateY >= y0 && gateY <= y1 + 1) {
      const cols: number[] = [];
      for (let x = x0; x <= x1; x++) {
        if (kind.get(toIdx(x, gateY - 1)) !== FLOOR) continue;
        cols.push(x);
        const cx = isoX(x, gateY - 0.2);
        const cy = isoY(x, gateY - 0.2);
        for (let n = 0; n < 5; n++) {
          const gx = grain(x * 31 + n);
          const r = tw * (0.07 + gx * 0.05);
          const bx = cx + (n - 2) * tw * 0.09;
          const by = cy - (n % 2) * th * 0.18 + (n - 2) * th * 0.09;
          ctx.fillStyle = 'rgb(24,28,40)';
          ellipse(bx, by, r, r * 0.8);
          ctx.fill();
          ctx.fillStyle = 'rgb(44,52,72)';
          ellipse(bx - r * 0.2, by - r * 0.25, r * 0.6, r * 0.45);
          ctx.fill();
        }
      }
      if (cols.length > 0) {
        const mx = cols.reduce((s, v) => s + v, 0) / cols.length;
        label(
          'opens tomorrow',
          isoX(mx, gateY + 0.3),
          isoY(mx, gateY + 0.3),
          0.9,
          true
        );
      }
    }
  }

  // ---- Light: darkness closes in, then the lantern pours warm light back.
  const vignette = ctx.createRadialGradient(
    lampX,
    lampY,
    tw * 1.4,
    lampX,
    lampY,
    Math.max(viewW, viewH) * 0.78
  );
  vignette.addColorStop(0, 'rgba(4,5,9,0)');
  vignette.addColorStop(1, `rgba(4,5,9,${light > 0 ? 0.74 : 0.86})`);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, viewW, viewH);

  const strength = light > 0 ? 0.3 : 0.12;
  const radius = tw * reach * 0.72 * flicker;
  const floorY = isoY(drawX, drawY);
  ctx.globalCompositeOperation = 'lighter';
  ctx.save();
  ctx.translate(lampX, floorY);
  ctx.scale(1, 0.6);
  const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  pool.addColorStop(0, `rgba(255,190,96,${strength})`);
  pool.addColorStop(0.45, `rgba(242,160,70,${strength * 0.36})`);
  pool.addColorStop(1, 'rgba(242,160,70,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
  if (light > 0) {
    const halo = ctx.createRadialGradient(
      lampX,
      lampY,
      0,
      lampX,
      lampY,
      tw * 0.7
    );
    halo.addColorStop(0, `rgba(255,214,140,${0.55 * flicker})`);
    halo.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(lampX - tw * 0.7, lampY - tw * 0.7, tw * 1.4, tw * 1.4);
  }
  for (const m of motes) {
    if (reduced) break;
    m.z +=
      m.v *
      dt *
      (look.mote === 'firefly' ? 0.35 : look.mote === 'pixel' ? 1.6 : 1);
    if (m.z > 1) {
      m.z = 0;
      m.x = Math.random() * 9 - 4.5;
      m.y = Math.random() * 9 - 4.5;
    }
    const dist = Math.hypot(m.x, m.y);
    const mx =
      isoX(drawX + m.x, drawY + m.y) +
      Math.sin(ambientTime / 900 + m.s * 9) * tw * 0.08;
    const my = isoY(drawX + m.x, drawY + m.y) - m.z * wh * 2.2;
    if (look.mote === 'firefly') {
      // Fireflies glow on their own, so they show beyond the lantern too.
      const blink = Math.max(
        0,
        Math.sin(ambientTime / (500 + m.s * 700) + m.s * 40)
      );
      const a = blink * Math.sin(m.z * Math.PI) * Math.max(0, 1 - dist / 6);
      if (a <= 0.02) continue;
      const fx = mx + Math.sin(ambientTime / 1300 + m.s * 20) * tw * 0.3;
      ctx.fillStyle = `rgba(200,255,120,${a * 0.25})`;
      ellipse(fx, my, 5 + m.s * 3, 5 + m.s * 3);
      ctx.fill();
      ctx.fillStyle = `rgba(230,255,170,${a})`;
      ellipse(fx, my, 1.4 + m.s, 1.4 + m.s);
      ctx.fill();
      continue;
    }
    if (light <= 0) continue;
    const near = Math.max(0, 1 - dist / reach);
    if (near <= 0) continue;
    if (look.mote === 'pixel') {
      // Bits of data floating up, now and then glitching sideways.
      const glitch =
        Math.sin(ambientTime / 90 + m.s * 50) > 0.97 ? tw * 0.1 : 0;
      ctx.fillStyle = rgba(
        accentOf(regionOf(pos)),
        near * Math.sin(m.z * Math.PI) * 0.85
      );
      const size = 1.5 + m.s * 2;
      ctx.fillRect(Math.round(mx + glitch), Math.round(my), size, size);
      continue;
    }
    ctx.fillStyle = `rgba(255,214,150,${near * Math.sin(m.z * Math.PI) * 0.7})`;
    ellipse(mx, my, 1 + m.s * 1.2, 1 + m.s * 1.2);
    ctx.fill();
  }

  // Sparks from freshly lit tiles and pickups.
  for (let n = sparks.length - 1; n >= 0; n--) {
    const p = sparks[n] as Spark;
    const t = (frameTime - p.born) / p.life;
    if (t < 0) continue;
    if (reduced || t >= 1) {
      sparks.splice(n, 1);
      continue;
    }
    const s = dt / 1000;
    p.x += p.vx * s;
    p.y += p.vy * s;
    p.z = Math.max(0, p.z + p.vz * s);
    p.vz -= 4.2 * s;
    ctx.fillStyle = rgba(p.color, (1 - t) * 0.95);
    ellipse(
      isoX(p.x, p.y),
      isoY(p.x, p.y) - p.z * wh,
      p.size * (1 - t * 0.5),
      p.size * (1 - t * 0.5)
    );
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // A relic lights the whole chamber for a moment.
  const flash = 1 - (frameTime - flashAt) / 700;
  if (!reduced && flash > 0) {
    ctx.fillStyle = `rgba(255,236,200,${flash * flash * 0.28})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // Numbers that rise from where something happened.
  for (let n = floaters.length - 1; n >= 0; n--) {
    const fl = floaters[n] as Floater;
    const t = (frameTime - fl.born) / 1500;
    if (t < 0) continue;
    if (t >= 1) {
      floaters.splice(n, 1);
      continue;
    }
    ctx.globalAlpha = t < 0.15 ? t / 0.15 : 1 - Math.max(0, (t - 0.6) / 0.4);
    ctx.font = `700 ${Math.round(
      Math.max(13, tw * 0.22)
    )}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const fx = isoX(fl.x, fl.y);
    const fy =
      isoY(fl.x, fl.y) -
      wh * 1.5 -
      (reduced ? 0 : ease(t) * th * 1.6) -
      fl.row * Math.max(16, tw * 0.28);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(6,8,13,0.85)';
    ctx.strokeText(fl.text, fx, fy);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fx, fy);
    ctx.globalAlpha = 1;
  }
};

// ---- Start ------------------------------------------------------------------

const loadSession = sessionLoader(
  async () => {
    const s = await call<SessionResponse>('/api/session');
    const wasRecovering = busy;
    const spentLastLight = wasRecovering && light > 0 && s.light === 0;
    if (
      session?.week !== s.week ||
      session?.dayIdx !== s.dayIdx ||
      session?.username !== s.username
    )
      mine.clear();
    kind.clear();
    seenAt.clear();
    shade.clear();
    trod.clear();
    fresh.clear();
    flasks.clear();
    relics.clear();
    water.clear();
    lamps.clear();
    signs.clear();
    burnedToday = !s.walkLessons.dark;
    tipOverride = null;
    session = s;
    walkHint = createWalkHints(s.walkLessons);
    applyTheme(themeOverride ?? s.theme);
    // Tiles known at load appear at once; only later discoveries fade in.
    absorbTiles(s.tiles, -10000);
    for (const i of s.trod) trod.add(i);
    for (const i of s.fresh) fresh.add(i);
    for (const f of s.flasks) flasks.add(f);
    for (const r of s.relics) relics.set(r.idx, r);
    for (const sign of s.signs) signs.set(sign.idx, sign);
    for (const l of s.lamps) lamps.set(l.idx, l);
    canLamp = s.canLamp;
    shades = s.shades;
    clockSkew = s.serverNow - Date.now();
    others = s.others;
    deeds = s.deeds;
    canSign = s.canSign;
    trailBy = s.trailBy;
    pos = s.pos;
    light = s.light;
    maxLight = s.maxLight;
    hint = s.hint;
    drawX = camX = idxX(pos);
    drawY = camY = idxY(pos);
    panX = panY = 0;
    renderDeeds();
    busy = false;
    refreshHud();
    if ((s.done && light <= 0) || spentLastLight) void showResult();
    else if (s.away) showAway(s.away, s.streak);
    else if (wasRecovering) toast('You are back where you stopped.');
    else if (s.firstVisit && s.inscription)
      toast(
        `Carved at the entrance: "${s.inscription.text}" u/${s.inscription.by}`,
        5200
      );
    else if (s.firstVisit && s.loggedIn && s.community.goal.warmedToday)
      toast(
        `Yesterday's explorers met their goal, so your lantern holds ${s.community.goal.light} more light today.`,
        3800
      );
  },
  (state) => {
    if (state !== 'loading') retryBtn.hidden = state === 'ready';
    retryBtn.disabled = state === 'loading';
    if (state === 'failed') {
      tipOverride = busy
        ? 'Could not restore the walk. Try again.'
        : 'Could not open the cave.';
      tipEl.textContent = tipOverride;
    } else if (state === 'loading') {
      tipOverride = busy
        ? 'Checking your saved position...'
        : 'Opening the cave...';
      tipEl.textContent = tipOverride;
    }
  }
);

retryBtn.addEventListener('click', () => void loadSession());
resize();
requestAnimationFrame(draw);
void loadSession();
