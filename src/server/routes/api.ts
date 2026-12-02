import { Hono } from 'hono';
import { dailyPostId, shortPostId, todayPostLink } from '../core/post-link.ts';
import { pinShareThread } from '../core/post.ts';
import { caveDate } from '../../shared/cave.ts';
import { context, reddit, redis } from '@devvit/web/server';
import type {
  ErrorResponse,
  JoinResponse,
  KindleRequest,
  ShareResponse,
  SignRequest,
  StepRequest,
} from '../../shared/api.ts';
import {
  GameError,
  type Player,
  avatarKnown,
  claimFlair,
  claimShare,
  getRecap,
  getResult,
  getSession,
  getSummary,
  kindleSign,
  leaveLamp,
  markJoined,
  placeSign,
  refillLight,
  releaseShare,
  rememberAvatar,
  takeSteps,
} from '../core/game.ts';

export const api = new Hono();

const currentPlayer = async (): Promise<Player> => {
  const id = context.userId ?? null;
  if (!id) return { id: null, name: 'traveller' };
  const name = await reddit.getCurrentUsername();
  return { id, name: name ?? 'traveller' };
};

const fail = (message: string): ErrorResponse => ({ type: 'error', message });

/** Shows the explorer's rank as their flair in this subreddit. Never blocks the game. */
const wearRank = async (
  id: string,
  username: string,
  title: string
): Promise<void> => {
  try {
    if (!context.subredditName || !(await claimFlair(redis, id, title))) return;
    await reddit.setUserFlair({
      subredditName: context.subredditName,
      username,
      text: `🏮 ${title}`,
    });
  } catch (error) {
    console.error('flair failed', error);
  }
};

/** Looks up an explorer's Snoovatar once, so others can see it on the map. Never blocks the game. */
const learnAvatar = async (name: string): Promise<void> => {
  try {
    if (await avatarKnown(redis, name)) return;
    await rememberAvatar(
      redis,
      name,
      (await reddit.getSnoovatarUrl(name)) ?? null
    );
  } catch (error) {
    console.error('snoovatar lookup failed', error);
  }
};

api.get('/summary', async (c) => {
  try {
    const now = Date.now();
    const [summary, todayUrl] = await Promise.all([
      currentPlayer().then((player) => getSummary(redis, player, now)),
      context.postId
        ? todayPostLink(redis, now, context.subredditName, context.postId)
        : null,
    ]);
    return c.json({ ...summary, todayUrl });
  } catch (error) {
    console.error('summary failed', error);
    return c.json(
      fail('The cave is quiet right now. Try again in a moment.'),
      500
    );
  }
});

api.get('/session', async (c) => {
  try {
    const player = await currentPlayer();
    if (player.id) await learnAvatar(player.name);
    return c.json(await getSession(redis, player, Date.now()));
  } catch (error) {
    console.error('session failed', error);
    return c.json(fail('Could not open the cave. Try again in a moment.'), 500);
  }
});

api.get('/recap', async (c) => {
  try {
    const now = Date.now();
    const week = Number(context.postData?.week ?? caveDate(now).week);
    const recap = await getRecap(redis, week, now);
    recap.todayUrl = await todayPostLink(redis, now, context.subredditName);
    return c.json(recap);
  } catch (error) {
    if (error instanceof GameError) return c.json(fail(error.message), 400);
    console.error('recap failed', error);
    return c.json(
      fail('The map would not unroll. Try again in a moment.'),
      500
    );
  }
});

api.post('/step', async (c) => {
  try {
    const player = await currentPlayer();
    if (!player.id)
      return c.json(fail('Log in to Reddit to explore the cave.'), 401);
    const body = await c.req.json<StepRequest>();
    if (!Array.isArray(body.path)) return c.json(fail('Bad request.'), 400);
    return c.json(
      await takeSteps(
        redis,
        { id: player.id, name: player.name },
        body.path,
        Date.now()
      )
    );
  } catch (error) {
    console.error('step failed', error);
    return c.json(fail('That step did not land. Try again.'), 500);
  }
});

api.post('/end', async (c) => {
  try {
    const player = await currentPlayer();
    if (!player.id)
      return c.json(fail('Log in to Reddit to explore the cave.'), 401);
    const result = await getResult(
      redis,
      { id: player.id, name: player.name },
      Date.now()
    );
    await wearRank(player.id, player.name, result.title.title);
    return c.json({ ...result, subreddit: context.subredditName ?? null });
  } catch (error) {
    console.error('end failed', error);
    return c.json(fail('Could not load your result. Try again.'), 500);
  }
});

/** True when the player moderates the subreddit the game is running in. */
const isModerator = async (username: string): Promise<boolean> => {
  if (!context.subredditName) return false;
  const mods = await reddit
    .getModerators({ subredditName: context.subredditName, username })
    .all();
  return mods.some((m) => m.username.toLowerCase() === username.toLowerCase());
};

api.post('/refill', async (c) => {
  try {
    const player = await currentPlayer();
    if (!player.id || !(await isModerator(player.name)))
      return c.json(fail('Nothing happens.'), 403);
    return c.json(
      await refillLight(redis, { id: player.id, name: player.name }, Date.now())
    );
  } catch (error) {
    console.error('refill failed', error);
    return c.json(fail('The lantern would not refill.'), 500);
  }
});

api.post('/sign', async (c) => {
  try {
    const player = await currentPlayer();
    if (!player.id)
      return c.json(fail('Log in to Reddit to leave a sign.'), 401);
    const body = await c.req.json<SignRequest>();
    return c.json(
      await placeSign(
        redis,
        { id: player.id, name: player.name },
        body.phrase,
        Date.now()
      )
    );
  } catch (error) {
    if (error instanceof GameError) return c.json(fail(error.message), 400);
    console.error('sign failed', error);
    return c.json(fail('The sign would not stand. Try again.'), 500);
  }
});

api.post('/kindle', async (c) => {
  try {
    const player = await currentPlayer();
    if (!player.id)
      return c.json(fail('Log in to Reddit to kindle a sign.'), 401);
    const body = await c.req.json<KindleRequest>();
    return c.json(
      await kindleSign(
        redis,
        { id: player.id, name: player.name },
        body.idx,
        Date.now()
      )
    );
  } catch (error) {
    if (error instanceof GameError) return c.json(fail(error.message), 400);
    console.error('kindle failed', error);
    return c.json(fail('The spark did not catch. Try again.'), 500);
  }
});

api.post('/join', async (c) => {
  try {
    const player = await currentPlayer();
    if (!player.id)
      return c.json(fail('Log in to Reddit to join the subreddit.'), 401);
    await reddit.subscribeToCurrentSubreddit();
    await markJoined(redis, player.id);
    return c.json<JoinResponse>({ type: 'join' });
  } catch (error) {
    console.error('join failed', error);
    return c.json(fail('Could not join right now. Try again.'), 500);
  }
});

api.post('/lamp', async (c) => {
  try {
    const player = await currentPlayer();
    if (!player.id)
      return c.json(fail('Log in to Reddit to leave a lamp.'), 401);
    return c.json(
      await leaveLamp(redis, { id: player.id, name: player.name }, Date.now())
    );
  } catch (error) {
    if (error instanceof GameError) return c.json(fail(error.message), 400);
    console.error('lamp failed', error);
    return c.json(fail('The lamp would not stay lit. Try again.'), 500);
  }
});

api.post('/share', async (c) => {
  try {
    const player = await currentPlayer();
    if (!player.id)
      return c.json(fail('Log in to Reddit to post your result.'), 401);
    if (!context.postId) {
      console.warn('share refused: no postId in context');
      return c.json(fail('Open the game from its post to share.'), 400);
    }
    const who = { id: player.id, name: player.name };
    const now = Date.now();
    const todayId = await dailyPostId(redis, now);
    if (!todayId)
      return c.json(
        fail("Today's post is being prepared. Try sharing again shortly."),
        503
      );
    if (shortPostId(todayId) !== shortPostId(context.postId))
      return c.json(
        fail(
          'Today has a new post. Reopen this post and choose "Open today\'s post" to share there.'
        ),
        400
      );
    const thread = await pinShareThread(context.postId);
    if (!thread)
      return c.json(
        fail('Getting the share thread ready. Try again in a moment.'),
        503
      );
    const text = await claimShare(redis, who, now);
    try {
      const comment = await reddit.submitComment({
        id: thread,
        text,
        runAs: 'USER',
      });
      console.log(
        `share posted ${comment.id} under ${thread} on ${context.postId}`
      );
    } catch (error) {
      await releaseShare(redis, who, now);
      throw error;
    }
    return c.json<ShareResponse>({ type: 'share', text });
  } catch (error) {
    if (error instanceof GameError) {
      console.warn(`share refused: ${error.message}`);
      return c.json(fail(error.message), 400);
    }
    console.error('share failed', error);
    return c.json(fail('Could not post your result. Try again.'), 500);
  }
});
