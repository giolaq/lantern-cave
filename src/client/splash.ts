import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import type { SummaryResponse } from '../shared/api.ts';
import { CAVE_W, REGION_COUNT, REGION_H } from '../shared/cave.ts';
import { THEMES, regionInfo } from '../shared/themes.ts';

const el = (id: string): HTMLElement => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node;
};

let todayUrl: string | null = null;

el('enter').addEventListener('click', (event) => {
  if (todayUrl) navigateTo(todayUrl);
  else requestExpandedMode(event, 'game');
});

/** Today's lit tiles as a small glowing map. Only lit tiles are drawn, never unlit floor. */
const drawTrail = (trail: [number, number][], accent: string): void => {
  const canvas = el('trail') as HTMLCanvasElement;
  const cell = 6;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = CAVE_W * cell * ratio;
  canvas.height = REGION_H * cell * ratio;
  canvas.style.width = `${CAVE_W * cell}px`;
  canvas.style.height = `${REGION_H * cell}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  ctx.shadowColor = accent;
  ctx.shadowBlur = 8;
  ctx.fillStyle = accent;
  for (const [x, y] of trail) {
    ctx.beginPath();
    ctx.roundRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1, 1.5);
    ctx.fill();
  }
};

const plural = (n: number, one: string, many: string): string =>
  `${n} ${n === 1 ? one : many}`;

const load = async (): Promise<void> => {
  try {
    const res = await fetch('/api/summary');
    if (!res.ok) return;
    const s = (await res.json()) as SummaryResponse;
    const theme = THEMES[s.theme];
    const region = regionInfo(s.theme, s.dayIdx);
    document.body.dataset.theme = s.theme;
    el('splash').dataset.mode = s.newcomer ? 'new' : 'regular';

    if (s.newcomer) {
      el('kicker').textContent = `Lantern · Day ${
        s.dayIdx + 1
      } of ${REGION_COUNT} · ${s.regionName}`;
      el('title').textContent = `Light up a dark ${theme.place}, together`;
      el('blurb').hidden = true;
      el('rules').hidden = false;
      el('rules-short').hidden = false;
    } else {
      el('kicker').textContent = `Lantern · Day ${
        s.dayIdx + 1
      } of ${REGION_COUNT} · ${theme.tagline}`;
      el('title').textContent = s.regionName;
      el('blurb').textContent = s.inscription
        ? `Carved at the entrance: "${s.inscription.text}" u/${s.inscription.by}`
        : s.signKindles > 0
        ? `Your signs earned ${plural(
            s.signKindles,
            'kindle',
            'kindles'
          )} this week.`
        : s.regionBlurb;
    }

    // Today's paths replace the cave mouth once anyone has lit a tile.
    if (s.trail.length > 0) {
      drawTrail(s.trail, region.accent);
      el('entrance').hidden = true;
      el('trail-figure').hidden = false;
      el('trail-caption').textContent = `Today's lit trails in ${s.regionName}`;
    }

    const pct =
      s.community.total > 0
        ? Math.round((s.community.mapped / s.community.total) * 100)
        : 0;
    el('pct').textContent = `${pct}%`;
    el('fill').style.width = `${pct}%`;
    const relic = s.relicFoundBy
      ? `relic found by u/${s.relicFoundBy}`
      : 'relic not found yet';
    el('sub').textContent = `${plural(
      s.community.explorersToday,
      'explorer',
      'explorers'
    )} today · ${relic}`;
    const goal = s.community.goal;
    el('goal').textContent = goal.warmedToday
      ? `Yesterday's explorers met their goal: every lantern holds ${goal.light} more light today.`
      : goal.mapped >= goal.needed
      ? `Goal reached: everyone gets +${goal.light} light tomorrow.`
      : `Light ${goal.needed} tiles here today and everyone gets +${goal.light} light tomorrow (${goal.mapped} so far).`;

    const mine: string[] = [];
    if (s.light === null) mine.push('Log in to Reddit to carry a lantern');
    else if (s.newcomer) mine.push(`You start with ${s.light} light`);
    else {
      if (s.rankTitle) mine.push(s.rankTitle);
      mine.push(`${s.light} light left`);
      if (s.streak > 1) mine.push(`${s.streak}-day streak`);
      if (s.deedsDone > 0) mine.push(`${s.deedsDone}/3 deeds`);
    }
    el('you').textContent = mine.join(' · ');

    todayUrl = s.todayUrl;
    el('enter').textContent = todayUrl
      ? "Open today's post"
      : s.light === 0
      ? 'See the map'
      : `Enter the ${theme.place}`;
  } catch {
    // The splash still works without live numbers.
  }
};

void load();
