import { context, reddit, redis } from '@devvit/web/server';
import { caveDate } from '../../shared/cave.ts';
import { postTitle, recapTitle } from './game.ts';
import { THREAD_TEXT, shareThreadFor } from './share-thread.ts';

const CLAIMS = 'post-claims';
const RECENT_POST_LIMIT = 25;
const RECONCILE_AFTER_MS = 30_000;

export class PostClaimPending extends Error {}

const registeredId = async (registry: string, field: string) => {
  const id = await redis.hGet(registry, field);
  if (id === 'pending') {
    // Older versions did not tag their submissions. Preserve the unresolved claim.
    throw new PostClaimPending(`Legacy pending post: ${registry}/${field}`);
  }
  return id;
};

/** Only a matching tag from our app in this installation can repair the registry. */
const findSubmittedPost = async (claim: string, title: string) => {
  const recent = await reddit
    .getNewPosts({
      subredditName: context.subredditName,
      limit: RECENT_POST_LIMIT,
    })
    .all();
  let match: string | undefined;
  for (const post of recent) {
    if (
      post.subredditName.toLowerCase() !==
        context.subredditName.toLowerCase() ||
      post.authorName.toLowerCase() !== context.appSlug.toLowerCase() ||
      post.title !== title
    )
      continue;
    if ((await reddit.getPostData(post.id))?.lanternPostClaim !== claim)
      continue;
    if (match && match !== post.id)
      throw new PostClaimPending(
        `Multiple posts have claim ${claim}; owner review needed`
      );
    match = post.id;
  }
  return match;
};

const postOnce = async (
  registry: 'posts' | 'recaps',
  field: string,
  title: string,
  submit: (claim: string) => Promise<{ id: string }>
): Promise<{ id: string; created: boolean }> => {
  const existing = await registeredId(registry, field);
  if (existing) return { id: existing, created: false };

  const key = `${registry}:${field}`;
  const token = `${Date.now()}:${crypto.randomUUID()}`;
  const winner = (await redis.hSetNX(CLAIMS, key, token)) === 1;
  let id: string | undefined;
  if (winner) {
    // A thrown SDK request may mean Reddit accepted the post but its reply was lost.
    // The claim stays in Redis, including when saving the returned ID fails.
    try {
      id = (await submit(token)).id;
    } catch (cause) {
      throw new PostClaimPending(
        `Unconfirmed submission for ${key} (${token})`,
        { cause }
      );
    }
  } else {
    const claim = await redis.hGet(CLAIMS, key);
    if (claim && Date.now() - Number(claim.split(':')[0]) >= RECONCILE_AFTER_MS)
      id = await findSubmittedPost(claim, title);
    if (!id) {
      // The winner may have finished while this request was checking.
      const saved = await registeredId(registry, field);
      if (saved) return { id: saved, created: false };
      throw new PostClaimPending(
        `Awaiting confirmation for ${key} (${claim ?? 'missing claim'})`
      );
    }
  }

  // A slow winner and a reconciler may arrive together. Keep the first confirmed ID.
  if ((await redis.hSetNX(registry, field, id)) === 1)
    return { id, created: winner };
  const saved = await registeredId(registry, field);
  if (saved !== id)
    throw new PostClaimPending(
      `Conflicting post ID for ${key}; owner review needed`
    );
  return { id: saved, created: winner };
};

/** Creates today's post once. */
export const ensureDailyPost = async (): Promise<{
  id: string;
  created: boolean;
}> => {
  const now = Date.now();
  const title = postTitle(now);
  return postOnce('posts', String(caveDate(now).dayNum), title, (claim) =>
    reddit.submitCustomPost({ title, postData: { lanternPostClaim: claim } })
  );
};

const isPostId = (id: string): id is `t3_${string}` => id.startsWith('t3_');
const isCommentId = (id: string): id is `t1_${string}` => id.startsWith('t1_');

/**
 * The app's pinned comment on a daily post, created once. Shared results are
 * posted as replies to it, as Reddit asks for automated comments. Returns null
 * while another request is still creating it.
 */
export const pinShareThread = async (
  postId: string
): Promise<`t1_${string}` | null> => {
  if (!isPostId(postId)) return null;
  const id = await shareThreadFor(redis, postId, async () => {
    const comment = await reddit.submitComment({
      id: postId,
      text: THREAD_TEXT,
    });
    try {
      await comment.distinguish(true);
    } catch (error) {
      // Still a usable thread without the pin; the app may lack moderator rights.
      console.warn('share thread not pinned', error);
    }
    return comment.id;
  });
  return id && isCommentId(id) ? id : null;
};

/** One final recap per expedition, or one active map per day during the week. */
export const ensureRecapPost = async (
  week: number
): Promise<{ id: string; created: boolean }> => {
  const now = Date.now();
  const date = caveDate(now);
  const field = week < date.week ? String(week) : `${week}:${date.dayNum}`;
  const title = recapTitle(week, now);
  return postOnce('recaps', field, title, (claim) =>
    reddit.submitCustomPost({
      title,
      entry: 'recap',
      postData: { week, lanternPostClaim: claim },
    })
  );
};
