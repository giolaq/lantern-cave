import { Hono } from 'hono';
import type { TriggerResponse, UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { caveDate } from '../../shared/cave.ts';
import {
  ensureDailyPost,
  ensureRecapPost,
  PostClaimPending,
} from '../core/post.ts';
import { postPermalink } from '../core/post-link.ts';

const pendingNotice =
  'This post is awaiting confirmation. Try again shortly. If it stays pending, contact the app owner.';

export const internal = new Hono();

internal.post('/menu/post-create', async (c) => {
  try {
    const post = await ensureDailyPost();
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

internal.post('/triggers/on-app-install', async (c) => {
  try {
    const post = await ensureDailyPost();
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
  try {
    const post = await ensureDailyPost();
    return c.json({ status: 'ok', postId: post.id, created: post.created });
  } catch (error) {
    console.error('daily post failed', error);
    if (error instanceof PostClaimPending)
      return c.json({ status: 'pending', message: pendingNotice }, 503);
    return c.json({ status: 'error' }, 500);
  }
});
