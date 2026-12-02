import type { Store } from './store.ts';

/** Post id -> id of the app's pinned comment that collects shared results, or a pending claim. */
const THREADS = 'share-threads';
const PENDING = 'pending:';
/** A claim older than this is treated as abandoned, so a crash cannot block sharing forever. */
export const THREAD_CLAIM_MS = 30_000;
const WAIT_MS = 250;
const WAITS = 8;

/** The text of the pinned comment. Results are replies to it, so top-level comments stay for conversation. */
export const THREAD_TEXT = [
  '🏮 **Share your descent here.**',
  'Snapshots posted from the game land as replies to this comment.',
  'Top-level comments are for talking with other explorers: tell the next one what you found. Tomorrow, the top comment is carved at the entrance.',
].join('\n\n');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The comment id under which results are shared for a post, creating and
 * pinning it once. Concurrent callers wait for the first one; returns null if
 * another caller is still creating it after a short wait.
 */
export const shareThreadFor = async (
  store: Store,
  postId: string,
  create: () => Promise<string>,
  nowMs: () => number = Date.now
): Promise<string | null> => {
  for (let attempt = 0; attempt <= WAITS; attempt++) {
    const existing = await store.hGet(THREADS, postId);
    if (existing && !existing.startsWith(PENDING)) return existing;
    const stale =
      existing !== undefined &&
      nowMs() - Number(existing.slice(PENDING.length)) > THREAD_CLAIM_MS;
    const claim = `${PENDING}${nowMs()}`;
    const won =
      existing === undefined
        ? (await store.hSetNX(THREADS, postId, claim)) === 1
        : stale && (await store.hSet(THREADS, { [postId]: claim }), true);
    if (won) {
      try {
        const id = await create();
        await store.hSet(THREADS, { [postId]: id });
        return id;
      } catch (error) {
        await store.hDel(THREADS, [postId]);
        throw error;
      }
    }
    if (attempt < WAITS) await sleep(WAIT_MS);
  }
  return null;
};
