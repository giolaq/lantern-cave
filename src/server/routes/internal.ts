import { Hono } from 'hono';
import type { TriggerResponse, UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { ensureDailyPost } from '../core/post.ts';

export const internal = new Hono();

internal.post('/menu/post-create', async (c) => {
  try {
    const post = await ensureDailyPost();
    return c.json<UiResponse>({
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
    });
  } catch (error) {
    console.error('menu post-create failed', error);
    return c.json<UiResponse>({ showToast: "Could not create today's post" }, 400);
  }
});

internal.post('/triggers/on-app-install', async (c) => {
  try {
    const post = await ensureDailyPost();
    return c.json<TriggerResponse>({ status: 'success', message: `Post ${post.id} ready` });
  } catch (error) {
    console.error('install trigger failed', error);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
});

internal.post('/scheduler/daily-post', async (c) => {
  try {
    const post = await ensureDailyPost();
    return c.json({ status: 'ok', postId: post.id, created: post.created });
  } catch (error) {
    console.error('daily post failed', error);
    return c.json({ status: 'error' }, 500);
  }
});
