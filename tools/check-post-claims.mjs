// Run the real daily and recap post paths with isolated Redis and Reddit fakes.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createMemoryStore } from '../src/server/core/store.ts';
import { caveDate } from '../src/shared/cave.ts';

const context = { appSlug: 'lantern-cave', subredditName: 'test_cave' };
const redis = createMemoryStore();
let posts = [];
let submit, submitCount, scans, now;
const reddit = {
  submitCustomPost: async (opts) => {
    submitCount++;
    return submit(opts);
  },
  getNewPosts: ({ subredditName, limit }) => {
    assert.equal(subredditName, context.subredditName);
    assert.equal(limit, 25);
    scans++;
    return { all: async () => posts.slice(0, limit) };
  },
  getPostData: async (id) => posts.find((post) => post.id === id)?.postData,
};
mock.module('@devvit/web/server', { namedExports: { context, redis, reddit } });
const { ensureDailyPost, ensureRecapPost, PostClaimPending } = await import(
  '../src/server/core/post.ts'
);
mock.method(Date, 'now', () => now);

const publish = (options) => {
  const post = {
    ...options,
    id: 't3_' + (posts.length + 1).toString(36),
    authorName: context.appSlug,
    subredditName: context.subredditName,
  };
  posts.unshift(post);
  return post;
};
const reset = (day) => {
  now = Date.UTC(2026, 10, day, 12);
  Object.assign(redis, createMemoryStore());
  posts = [];
  scans = 0;
  submitCount = 0;
  submit = publish;
};
const dayKey = () => String(caveDate(now).dayNum);
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

for (const kind of ['daily', 'map so far', 'final recap']) {
  test(
    kind +
      ' submits once when an overlapping caller arrives during a stalled submission',
    async () => {
      reset(20);
      const week = caveDate(now).week;
      const ensure =
        kind === 'daily'
          ? ensureDailyPost
          : () => ensureRecapPost(kind === 'final recap' ? week - 1 : week);
      const started = deferred(),
        finish = deferred();
      submit = async (options) => {
        started.resolve();
        await finish.promise;
        return publish(options);
      };
      const first = ensure();
      await started.promise;
      await assert.rejects(ensure(), PostClaimPending);
      assert.equal(scans, 0);
      assert.equal(submitCount, 1);
      finish.resolve();
      const confirmed = await first;
      assert.deepEqual(confirmed, { id: 't3_1', created: true });
      assert.deepEqual(await ensure(), { id: confirmed.id, created: false });
      assert.equal(submitCount, 1);
      if (kind !== 'daily')
        assert.equal(
          posts[0].postData.week,
          kind === 'final recap' ? week - 1 : week
        );
    }
  );
}

test('a lost response is reconciled only to the tagged post from the same app and installation', async () => {
  reset(21);
  submit = async (opts) => {
    publish(opts);
    throw Error('reply lost after acceptance');
  };
  await assert.rejects(ensureDailyPost(), PostClaimPending);
  const accepted = posts[0];
  posts.unshift(
    { ...accepted, id: 't3_2', authorName: 'other' },
    { ...accepted, id: 't3_3', subredditName: 'other' },
    {
      ...accepted,
      id: 't3_4',
      postData: { lanternPostClaim: 'different attempt' },
    }
  );
  await assert.rejects(ensureDailyPost(), PostClaimPending);
  now += 30_000;
  assert.deepEqual(await ensureDailyPost(), {
    id: accepted.id,
    created: false,
  });
  assert.equal(await redis.hGet('posts', dayKey()), accepted.id);
  assert.equal(submitCount, 1);
  assert.equal(scans, 1);
});

test('repair and a slow winner agree even if the published post becomes visible before its response', async () => {
  reset(22);
  const accepted = deferred(),
    finish = deferred();
  submit = async (opts) => {
    const post = publish(opts);
    accepted.resolve();
    await finish.promise;
    return post;
  };
  const first = ensureDailyPost();
  await accepted.promise;
  now += 30_000;
  assert.deepEqual(await ensureDailyPost(), { id: 't3_1', created: false });
  finish.resolve();
  assert.deepEqual(await first, { id: 't3_1', created: true });
  assert.equal(submitCount, 1);
});

test('failure to record the returned recap ID leaves a recoverable claim', async () => {
  reset(23);
  const week = caveDate(now).week - 1;
  const hSetNX = redis.hSetNX;
  const failWrite = mock.method(redis, 'hSetNX', async (hash, ...args) => {
    if (hash === 'recaps') throw Error('result write failed');
    return hSetNX(hash, ...args);
  });
  await assert.rejects(ensureRecapPost(week), /result write failed/);
  failWrite.mock.restore();
  assert.ok(await redis.hGet('post-claims', 'recaps:' + week));
  now += 30_000;
  assert.deepEqual(await ensureRecapPost(week), { id: 't3_1', created: false });
  assert.equal(submitCount, 1);
});

test('an abandoned claim stays reserved even when lookup returns no match', async () => {
  reset(24);
  const key = 'posts:' + dayKey(),
    owner = now + ':abandoned-owner';
  await redis.hSetNX('post-claims', key, owner);
  now += 90_000;
  await assert.rejects(ensureDailyPost(), PostClaimPending);
  assert.equal(await redis.hGet('post-claims', key), owner);
  assert.equal(await redis.hGet('posts', dayKey()), undefined);
  assert.equal(submitCount, 0);
});

test('an SDK rejection without a visible post is not proof of non-delivery', async () => {
  reset(25);
  submit = async () => {
    throw Error('submit failed');
  };
  await assert.rejects(ensureDailyPost(), PostClaimPending);
  now += 30_000;
  await assert.rejects(ensureDailyPost(), PostClaimPending);
  assert.equal(posts.length, 0);
  assert.equal(submitCount, 1);
});

test('legacy IDs are reused and legacy pending fields require operator review', async () => {
  reset(26);
  await redis.hSet('posts', { [dayKey()]: 't3_legacy' });
  assert.deepEqual(await ensureDailyPost(), {
    id: 't3_legacy',
    created: false,
  });
  await redis.hSet('posts', { [dayKey()]: 'pending' });
  await assert.rejects(ensureDailyPost(), /Legacy pending/);
  assert.equal(submitCount, 0);
});

test('a definitive failure before any claim or Reddit call permits a later retry', async () => {
  reset(27);
  const failClaim = mock.method(redis, 'hSetNX', async () => {
    throw Error('rejected before write');
  });
  await assert.rejects(ensureDailyPost(), /rejected before write/);
  assert.equal(submitCount, 0);
  assert.equal(await redis.hGet('post-claims', 'posts:' + dayKey()), undefined);
  failClaim.mock.restore();
  assert.deepEqual(await ensureDailyPost(), { id: 't3_1', created: true });
  assert.equal(submitCount, 1);
});

test('conflicting Reddit evidence preserves both the claim and the empty canonical field', async () => {
  reset(28);
  submit = async (opts) => {
    publish(opts);
    publish(opts);
    throw Error('ambiguous reply');
  };
  await assert.rejects(ensureDailyPost(), PostClaimPending);
  now += 30_000;
  await assert.rejects(ensureDailyPost(), /Multiple posts/);
  assert.equal(await redis.hGet('posts', dayKey()), undefined);
  assert.equal(submitCount, 1);
});
