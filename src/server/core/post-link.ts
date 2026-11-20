import { caveDate } from '../../shared/cave.ts';
import type { Store } from './store.ts';

/** Reddit paths use the base36 ID. The API returns a t3-prefixed fullname. */
export const shortPostId = (id: string): string => id.replace(/^t3_/, '');

export const postPermalink = (subreddit: string, id: string): string =>
  `https://www.reddit.com/r/${subreddit}/comments/${shortPostId(id)}/`;

export const dailyPostId = async (
  store: Pick<Store, 'hGet'>,
  now: number
): Promise<string | null> => {
  const id = await store.hGet('posts', String(caveDate(now).dayNum));
  return !id || id === 'pending' ? null : id;
};

/** Older posts and weekly recaps point to the current UTC day's playable post. */
export const todayPostLink = async (
  store: Pick<Store, 'hGet'>,
  now: number,
  subreddit: string | undefined,
  from?: string
): Promise<string | null> => {
  if (!subreddit) return null;
  const id = await dailyPostId(store, now);
  if (!id) return null;
  if (from && shortPostId(from) === shortPostId(id)) return null;
  return postPermalink(subreddit, id);
};
