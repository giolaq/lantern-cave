import { reddit, redis } from '@devvit/web/server';
import { caveDate } from '../../shared/cave.ts';
import { postTitle, recapTitle } from './game.ts';

/**
 * Submits a post once per key. Safe to call from the scheduler, the install
 * trigger and the moderator menu: only the first caller posts.
 */
const postOnce = async (
  hash: string,
  key: string,
  submit: () => Promise<{ id: string }>
): Promise<{ id: string; created: boolean }> => {
  const claimed = await redis.hSetNX(hash, key, 'pending');
  if (claimed !== 1) {
    const existing = await redis.hGet(hash, key);
    if (existing && existing !== 'pending')
      return { id: existing, created: false };
  }
  try {
    const post = await submit();
    await redis.hSet(hash, { [key]: post.id });
    return { id: post.id, created: true };
  } catch (error) {
    await redis.hDel(hash, [key]);
    throw error;
  }
};

/** Creates today's post once. */
export const ensureDailyPost = async (): Promise<{
  id: string;
  created: boolean;
}> => {
  const now = Date.now();
  return postOnce('posts', String(caveDate(now).dayNum), () =>
    reddit.submitCustomPost({ title: postTitle(now) })
  );
};

/**
 * Creates the recap post for an expedition: once when the week is over, or
 * once a day for a moderator's "map so far" post while it is still running.
 */
export const ensureRecapPost = async (
  week: number
): Promise<{ id: string; created: boolean }> => {
  const now = Date.now();
  const date = caveDate(now);
  const key = week < date.week ? String(week) : `${week}:${date.dayNum}`;
  return postOnce('recaps', key, () =>
    reddit.submitCustomPost({
      title: recapTitle(week, now),
      entry: 'recap',
      postData: { week },
    })
  );
};
