// Run the production request handlers against an in-memory installation.
// Only Reddit's host services and the clock are replaced.
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { isAdjacent } from '../src/shared/cave.ts';
import { createMemoryStore } from '../src/server/core/store.ts';

const context = { subredditName: 'demo', userId: 't2_fixture' };
const posts = [];
const comments = [];
const redis = createMemoryStore();
const reddit = {
  getCurrentUsername: async () => 'fixture',
  getSnoovatarUrl: async () => null,
  setUserFlair: async () => {},
  submitCustomPost: async (options) => {
    const post = { ...options, id: 't3_' + (posts.length + 1).toString(36) };
    posts.push(post);
    return post;
  },
  submitComment: async (comment) => comments.push(comment),
};
mock.module('@devvit/web/server', { namedExports: { context, redis, reddit } });
const { internal } = await import('../src/server/routes/internal.ts');
const { api } = await import('../src/server/routes/api.ts');
const request = async (app, path, body, expected = 200) => {
  const options =
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        };
  const response = await app.request(path, options);
  const data = await response.json();
  assert.equal(response.status, expected, JSON.stringify(data));
  return data;
};

const walkAndReopen = async () => {
  const session = await request(api, '/session');
  const tile = session.tiles.floor.find(
    (i) => isAdjacent(session.pos, i) && !session.trod.includes(i)
  );
  assert.ok(tile !== undefined);
  const step = await request(api, '/step', { path: [tile] });
  assert.ok(step.trodNew.includes(tile));
  const reopened = await request(api, '/session');
  assert.equal(reopened.pos, step.pos);
  assert.equal(reopened.light, step.light);
  assert.equal((await request(api, '/end', {})).tilesToday, 1);
};

let now = Date.UTC(2026, 10, 20, 12);
mock.method(Date, 'now', () => now);
await request(internal, '/triggers/on-app-install', {});
await request(internal, '/triggers/on-app-install', {});
assert.equal(posts.length, 1);
const savedPost = posts[0].id;
for (const day of [20, 21, 23]) {
  now = Date.UTC(2026, 10, day, 12);
  context.postId = savedPost;
  if (day !== 20) {
    await request(api, '/share', {}, 503);
    await request(internal, '/scheduler/daily-post', {});
  }
  const current = posts.at(-1).id;
  const url =
    'https://www.reddit.com/r/demo/comments/' + current.slice(3) + '/';
  assert.equal(
    (await request(api, '/summary')).todayUrl,
    day === 20 ? null : url
  );
  await walkAndReopen();
  if (day !== 20) await request(api, '/share', {}, 400);
  context.postId = current;
  assert.equal((await request(api, '/summary')).todayUrl, null);
  await request(api, '/share', {});
  await request(api, '/share', {}, 400);
  assert.equal(comments.at(-1).id, current);
}
assert.equal(comments.length, 3);
assert.equal(posts.length, 4);
context.postData = posts.find((post) => post.entry === 'recap').postData;
const recap = await request(api, '/recap');
assert.ok(recap.final);
assert.ok(recap.mapped >= 2);
assert.ok(recap.todayUrl.endsWith('/' + posts.at(-1).id.slice(3) + '/'));
console.log(
  'Install, saved demo, resumed play, result, single share, daily and Monday rollover, and final recap passed.'
);
