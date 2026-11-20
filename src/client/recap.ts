import { navigateTo } from '@devvit/web/client';
import type { RecapResponse } from '../shared/api.ts';
import {
  CAVE_W,
  REGION_COUNT,
  REGION_H,
  idxX,
  idxY,
  regionOf,
} from '../shared/cave.ts';

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
};

const canvas = el<HTMLCanvasElement>('map');
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

/** Time each region takes to light up in the replay. */
const REGION_MS = 420;

let recap: RecapResponse | null = null;
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
let startedAt: number | null = null;
let frame: number | null = null;

const hexToRgb = (hex: string): number[] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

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

const row = (...parts: (Node | string)[]): HTMLLIElement => {
  const li = document.createElement('li');
  li.append(...parts);
  return li;
};

const span = (text: string, className: string): HTMLSpanElement => {
  const s = document.createElement('span');
  s.className = className;
  s.textContent = text;
  return s;
};

/** Tallest the map may get, so the lists below stay in view. */
const MAX_MAP_H = 220;

// The map lies on its side: the cave mouth is on the left, the deepest open region on the right.
const size = (): number => {
  const open = recap?.open ?? REGION_COUNT;
  const cols = open * REGION_H;
  const room = (canvas.parentElement as HTMLElement).clientWidth - 16;
  const cell = Math.min(room / cols, MAX_MAP_H / CAVE_W);
  const ratio = window.devicePixelRatio || 1;
  const width = cell * cols;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${cell * CAVE_W}px`;
  el('bands').style.width = `${width}px`;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(cell * CAVE_W * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return cell;
};

let cell = 0;

const draw = (elapsed: number | null): void => {
  if (!recap) return;
  const t = elapsed ?? Infinity;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let r = 0; r < recap.open; r++) {
    ctx.fillStyle =
      r % 2 === 0 ? 'rgba(236,229,211,0.025)' : 'rgba(236,229,211,0.045)';
    ctx.fillRect(r * REGION_H * cell, 0, REGION_H * cell, CAVE_W * cell);
  }

  ctx.fillStyle = 'rgba(120,130,150,0.22)';
  for (const i of recap.unwalked)
    ctx.fillRect(idxY(i) * cell, idxX(i) * cell, cell, cell);

  const accents = recap.regions.map((r) => hexToRgb(r.accent));
  for (const i of recap.trod) {
    const r = regionOf(i);
    // Within a region, tiles light from its top row down, like the day's descent.
    const at =
      r * REGION_MS + ((idxY(i) % REGION_H) / REGION_H) * REGION_MS * 1.4;
    const k = Math.min(1, Math.max(0, (t - at) / 260));
    if (k <= 0) continue;
    const [cr, cg, cb] = accents[r] ?? [242, 176, 74];
    ctx.fillStyle = `rgba(${cr},${cg},${cb},${0.35 + 0.6 * k})`;
    ctx.fillRect(idxY(i) * cell, idxX(i) * cell, cell, cell);
    if (k < 1) {
      ctx.fillStyle = `rgba(255,236,200,${(1 - k) * 0.8})`;
      ctx.fillRect(
        idxY(i) * cell - cell * 0.3,
        idxX(i) * cell - cell * 0.3,
        cell * 1.6,
        cell * 1.6
      );
    }
  }

  for (const i of recap.relics) {
    const at = regionOf(i) * REGION_MS + REGION_MS * 1.4;
    if (t < at) continue;
    const cx = (idxY(i) + 0.5) * cell;
    const cy = (idxX(i) + 0.5) * cell;
    const s = cell * (1.4 + 0.25 * Math.sin((elapsed ?? 0) / 300));
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 2.4);
    glow.addColorStop(0, 'rgba(255,220,150,0.55)');
    glow.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - s * 2.4, cy - s * 2.4, s * 4.8, s * 4.8);
    ctx.fillStyle = '#ffe2a6';
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.7, cy);
    ctx.lineTo(cx, cy + s);
    ctx.lineTo(cx - s * 0.7, cy);
    ctx.closePath();
    ctx.fill();
  }
};

const render = (r: RecapResponse): void => {
  el('kicker').textContent = r.final
    ? 'The week’s map'
    : `The map so far · day ${r.open} of ${REGION_COUNT}`;
  el('title').textContent = r.final
    ? 'Everything we lit together'
    : 'What we have lit so far';

  el('bands').replaceChildren(
    ...r.regions.map((region) => {
      const s = span(region.name, '');
      s.style.color = region.accent;
      s.title = region.name;
      return s;
    })
  );

  const pct = r.total > 0 ? Math.round((r.mapped / r.total) * 100) : 0;
  el('st-pct').textContent = `${pct}%`;
  el('st-explorers').textContent = String(r.explorers);
  el('st-relics').textContent = `${r.regions.filter((g) => g.relicBy).length}/${
    r.regions.length
  }`;

  el('regions').replaceChildren(
    ...r.regions.map((g) => {
      const dot = span('', 'dot');
      dot.style.background = g.accent;
      const detail = document.createElement('div');
      detail.className = 'region-detail';
      const relic = span('', 'region-relic');
      if (g.relicBy) relic.append(avatarBadge(g.relicByAvatar));
      relic.append(
        g.relicBy
          ? `Relic found by u/${g.relicBy}`
          : r.final
          ? 'Relic never found'
          : 'Relic still hidden'
      );
      detail.append(span(g.name, 'region-name'), relic);
      return row(
        dot,
        detail,
        span(`${g.mapped} of ${g.total} tiles mapped`, 'region-progress')
      );
    })
  );

  el('leaders').replaceChildren(
    ...(r.leaders.length > 0
      ? r.leaders.map((l, n) =>
          row(
            span(String(n + 1), 'dim'),
            avatarBadge(l.avatar),
            span(`u/${l.name}`, 'grow'),
            span(String(l.score), 'dim')
          )
        )
      : [row(span('Nobody has entered yet.', 'dim'))])
  );

  const top = r.cartographers[0];
  el('cartographer').textContent = top
    ? `u/${top.name} was first to light ${top.tiles} ${
        top.tiles === 1 ? 'tile' : 'tiles'
      }, more than anyone.`
    : '';
  el('sign').textContent = r.topSign
    ? `Most-kindled sign: “${r.topSign.phrase}” by u/${r.topSign.by}, kindled ${
        r.topSign.kindles
      } ${r.topSign.kindles === 1 ? 'time' : 'times'}.`
    : '';

  const go = el<HTMLButtonElement>('go');
  const url = r.todayUrl;
  go.hidden = url === null;
  if (url) go.onclick = () => navigateTo(url);
  el('foot').textContent = r.final
    ? 'The cave has closed. A new one opens every Monday, and nobody has seen it yet.'
    : `${REGION_COUNT - r.open} more ${
        REGION_COUNT - r.open === 1 ? 'region opens' : 'regions open'
      } this week, one a day at 00:00 UTC.`;
};

const finish = (): void => {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  startedAt = null;
  draw(null);
};

const tick = (now: number): void => {
  frame = null;
  if (!recap || startedAt === null) return;
  const elapsed = Math.max(0, now - startedAt);
  // The deepest region starts last. Allow its last tile to finish fading.
  const duration = (recap.open - 1) * REGION_MS + REGION_MS * 1.4 + 260;
  if (elapsed >= duration) {
    finish();
    return;
  }
  draw(elapsed);
  frame = requestAnimationFrame(tick);
};

const replay = (): void => {
  if (!recap) return;
  startedAt = performance.now();
  if (frame === null) frame = requestAnimationFrame(tick);
};

motionPreference.addEventListener('change', () => {
  if (motionPreference.matches) finish();
});

el('replay').addEventListener('click', replay);
window.addEventListener('resize', () => {
  if (!recap) return;
  cell = size();
  draw(startedAt === null ? null : performance.now() - startedAt);
});

const load = async (): Promise<void> => {
  try {
    const res = await fetch('/api/recap');
    const body = (await res.json()) as
      | RecapResponse
      | { type: 'error'; message: string };
    if (body.type !== 'recap') {
      el('title').textContent = body.message;
      return;
    }
    recap = body;
    render(body);
    cell = size();
    if (motionPreference.matches) finish();
    else replay();
  } catch {
    el('title').textContent =
      'The map would not unroll. Try again in a moment.';
  }
};

void load();
