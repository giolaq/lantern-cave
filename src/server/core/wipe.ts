import { caveDate } from '../../shared/cave.ts';
import { forgetCave, keys } from './game.ts';
import type { Store } from './store.ts';

/** How long a moderator has to choose the wipe a second time. */
export const WIPE_CONFIRM_MS = 60_000;
const ARMED = 'wipe-armed';

/**
 * Two-step confirmation: the first call arms the wipe for this moderator, a
 * second call within WIPE_CONFIRM_MS confirms it. Returns true on the second.
 */
export const confirmWipe = async (
  store: Store,
  userId: string,
  nowMs: number
): Promise<boolean> => {
  const armedAt = Number((await store.hGet(ARMED, userId)) ?? 0);
  if (nowMs - armedAt <= WIPE_CONFIRM_MS) {
    await store.hDel(ARMED, [userId]);
    return true;
  }
  await store.hSet(ARMED, { [userId]: String(nowMs) });
  return false;
};

/**
 * Starts this week over with a new cave: deletes the map, trails, relics,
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
