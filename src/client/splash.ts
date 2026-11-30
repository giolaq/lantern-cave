import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import type { SummaryResponse } from '../shared/api.ts';
import { REGION_COUNT } from '../shared/cave.ts';
import { THEMES } from '../shared/themes.ts';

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

const load = async (): Promise<void> => {
  try {
    const res = await fetch('/api/summary');
    if (!res.ok) return;
    const s = (await res.json()) as SummaryResponse;
    el('kicker').textContent = `Lantern · Day ${
      s.dayIdx + 1
    } of ${REGION_COUNT} · ${THEMES[s.theme].tagline}`;
    document.body.dataset.theme = s.theme;
    el('title').textContent = s.regionName;
    el('blurb').textContent =
      s.signKindles > 0
        ? `Your signs earned ${s.signKindles} ${
            s.signKindles === 1 ? 'kindle' : 'kindles'
          } this week.`
        : s.regionBlurb;
    const pct =
      s.community.total > 0
        ? Math.round((s.community.mapped / s.community.total) * 100)
        : 0;
    el('pct').textContent = `${pct}%`;
    el('fill').style.width = `${pct}%`;
    const who =
      s.community.explorersToday === 1
        ? '1 explorer today'
        : `${s.community.explorersToday} explorers today`;
    const relic = s.relicFoundBy
      ? `relic found by u/${s.relicFoundBy}`
      : 'relic still hidden';
    const goal = s.community.goal;
    const goalText =
      goal.mapped >= goal.needed
        ? `goal reached: +${goal.light} light tomorrow`
        : `goal ${goal.mapped}/${goal.needed} tiles for +${goal.light} light tomorrow`;
    el('sub').textContent = `${who} · ${relic} · ${goalText}`;
    if (s.inscription)
      el(
        'blurb'
      ).textContent = `Carved at the entrance: “${s.inscription.text}” u/${s.inscription.by}`;
    else if (goal.warmedToday)
      el(
        'blurb'
      ).textContent = `Yesterday’s explorers reached their goal: +${goal.light} light today.`;
    const mine: string[] = [];
    if (s.rankTitle) mine.push(s.rankTitle);
    if (s.light !== null) mine.push(`${s.light} light left`);
    if (s.streak > 1) mine.push(`${s.streak}-day streak`);
    if (s.deedsDone > 0) mine.push(`${s.deedsDone}/3 deeds`);
    el('you').textContent = mine.join(' · ');
    todayUrl = s.todayUrl;
    if (todayUrl) el('enter').textContent = 'Open today’s post';
    else if (s.light === 0) el('enter').textContent = 'See the map';
  } catch {
    // The splash still works without live numbers.
  }
};

void load();
