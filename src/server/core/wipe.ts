import { caveDate } from '../../shared/cave.ts';
import { forgetCave, keys } from './game.ts';
import type { Store } from './store.ts';

/**
 * Local preview only (`/preview/wipe`): starts this week over with a new cave: deletes the map, trails, relics,
 * lamps, signs, weekly scores and every player's days this week. Lifetime
 * tiles, streaks, names and Snoovatars stay. Cannot be undone.
 */
export const wipeWeek = async (
  store: Store,
  nowMs: number
): Promise<{ week: number; explorers: number }> => {
  const date = caveDate(nowMs);
  const week = date.week;
  const firstDay = date.dayNum - date.dayIdx;
  const doomed: string[] = [];
  const explorers = new Set<string>();
  for (let day = firstDay; day <= date.dayNum; day++) {
    const played = await store.zRange(keys.explorers(day), 0, -1, {
      by: 'rank',
    });
    for (const { member } of played) {
      explorers.add(member);
      doomed.push(keys.player(day, member), keys.trailWalkers(day, member));
    }
    doomed.push(keys.explorers(day), keys.fresh(week, day));
  }
  doomed.push(
    keys.trod(week),
    keys.relics(week),
    keys.watches(week),
    keys.echoes(week),
    keys.lamps(week),
    keys.lampsTaken(week),
    keys.leaders(week),
    keys.signs(week),
    keys.kindles(week),
    keys.kindled(week)
  );
  await store.del(...doomed);
  await store.hDel('seeds', [String(week)]);
  forgetCave(week);
  return { week, explorers: explorers.size };
};
