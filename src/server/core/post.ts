import { reddit, redis } from '@devvit/web/server';
import { caveDate } from '../../shared/cave.ts';
import { postTitle } from './game.ts';

/**
 * Creates today's post once. Safe to call from the scheduler, the install
 * trigger and the moderator menu: only the first caller of the day posts.
 */
export const ensureDailyPost = async (): Promise<{ id: string; created: boolean }> => {
  const now = Date.now();
  const day = String(caveDate(now).dayNum);
  const claimed = await redis.hSetNX('posts', day, 'pending');
  if (claimed !== 1) {
    const existing = await redis.hGet('posts', day);
    if (existing && existing !== 'pending') return { id: existing, created: false };
  }
  try {
    const post = await reddit.submitCustomPost({ title: postTitle(now) });
    await redis.hSet('posts', { [day]: post.id });
    return { id: post.id, created: true };
  } catch (error) {
    await redis.hDel('posts', [day]);
    throw error;
  }
};
