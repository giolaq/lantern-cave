import { Hono } from 'hono';
import type { TriggerResponse, UiResponse } from '@devvit/web/shared';
import { context, reddit, redis } from '@devvit/web/server';
import { caveDate } from '../../shared/cave.ts';
import {
  ensureDailyPost,
  ensureRecapPost,
  pinShareThread,
  PostClaimPending,
} from '../core/post.ts';
import { dailyPostId, postPermalink } from '../core/post-link.ts';
import { carveInscription, pickInscription } from '../core/inscription.ts';
import { confirmWipe, wipeWeek } from '../core/wipe.ts';

const DAY_MS = 86_400_000;

/** Pins the share thread as soon as a daily post exists. Sharing creates it later if this fails. */
const pinThread = async (postId: string): Promise<void> => {
  try {
    await pinShareThread(postId);
  } catch (error) {
    console.error('share thread failed', error);
  }
};

const isPostId = (id: string): id is `t3_${string}` => id.startsWith('t3_');

/** Carves yesterday's top comment at today's entrance. Never blocks the daily post. */
const carveYesterday = async (now: number): Promise<void> => {
  try {
    const postId = await dailyPostId(redis, now - DAY_MS);
    if (!postId || !isPostId(postId)) return;
    const comments = await reddit
      .getComments({ postId, sort: 'top', limit: 50 })
      .all();
    const choice = pickInscription(comments, postId, context.appSlug);
    if (choice) await carveInscription(redis, caveDate(now).dayNum, choice);
  } catch (error) {
    console.error('inscription failed', error);
  }
};

const pendingNotice =
  'This post is awaiting confirmation. Try again shortly. If it stays pending, contact the app owner.';

export const internal = new Hono();

internal.post('/menu/post-create', async (c) => {
  try {
    const post = await ensureDailyPost();
    await pinThread(post.id);
    return c.json<UiResponse>({
      navigateTo: postPermalink(context.subredditName, post.id),
    });
  } catch (error) {
    console.error('menu post-create failed', error);
    if (error instanceof PostClaimPending)
      return c.json<UiResponse>({ showToast: pendingNotice });
    return c.json<UiResponse>(
      { showToast: "Could not create today's post" },
      400
    );
  }
});

internal.post('/menu/recap-create', async (c) => {
  try {
    const post = await ensureRecapPost(caveDate(Date.now()).week);
    return c.json<UiResponse>({
      navigateTo: postPermalink(context.subredditName, post.id),
    });
  } catch (error) {
    console.error('menu recap-create failed', error);
    if (error instanceof PostClaimPending)
      return c.json<UiResponse>({ showToast: pendingNotice });
    return c.json<UiResponse>(
      { showToast: 'Could not create the map post' },
      400
    );
  }
});

internal.post('/menu/wipe-week', async (c) => {
  try {
    const now = Date.now();
    if (!context.userId)
      return c.json<UiResponse>({ showToast: 'Log in to wipe the week.' });
    if (!(await confirmWipe(redis, context.userId, now)))
      return c.json<UiResponse>({
        showToast:
          'This permanently wipes this week: map, trails, relics, lamps, signs and scores. Choose it again within 60 seconds to confirm.',
      });
    const out = await wipeWeek(redis, now);
    console.log(
      `week ${out.week} wiped by ${context.userId}: ${out.explorers} explorers reset`
    );
    return c.json<UiResponse>({
      showToast: `Week wiped. ${out.explorers} explorers reset; a new cave is ready.`,
    });
  } catch (error) {
    console.error('wipe failed', error);
    return c.json<UiResponse>({ showToast: 'Could not wipe the week' }, 400);
  }
});

internal.post('/triggers/on-app-install', async (c) => {
  try {
    const post = await ensureDailyPost();
    await pinThread(post.id);
    return c.json<TriggerResponse>({
      status: 'success',
      message: `Post ${post.id} ready`,
    });
  } catch (error) {
    console.error('install trigger failed', error);
    if (error instanceof PostClaimPending)
      return c.json<TriggerResponse>(
        { status: 'error', message: pendingNotice },
        503
      );
    return c.json<TriggerResponse>(
      { status: 'error', message: 'Failed to create post' },
      400
    );
  }
});

internal.post('/scheduler/daily-post', async (c) => {
  // On Monday, close last week with its map before the new cave opens.
  const date = caveDate(Date.now());
  if (date.dayIdx === 0) {
    try {
      await ensureRecapPost(date.week - 1);
    } catch (error) {
      console.error('weekly recap failed', error);
    }
  }
  await carveYesterday(Date.now());
  try {
    const post = await ensureDailyPost();
    await pinThread(post.id);
    return c.json({ status: 'ok', postId: post.id, created: post.created });
  } catch (error) {
    console.error('daily post failed', error);
    if (error instanceof PostClaimPending)
      return c.json({ status: 'pending', message: pendingNotice }, 503);
    return c.json({ status: 'error' }, 500);
  }
});
