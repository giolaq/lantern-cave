import type { Inscription } from '../../shared/api.ts';
import type { Store } from './store.ts';

/** The fields of a Reddit comment that decide whether it can be carved. */
export type CommentLike = {
  body: string;
  authorName: string;
  score: number;
  parentId: string;
  removed: boolean;
  spam: boolean;
};

const MAX_LENGTH = 100;

const inscriptionKey = (day: number) => `d:${day}:inscription`;

/** First line of a comment as plain text: no links, markup or extra spaces. */
const plainLine = (body: string): string =>
  (body.split('\n').find((line) => line.trim().length > 0) ?? '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_~`>#|^\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Picks the comment carved at tomorrow's entrance: the highest-scored top-level
 * comment that a moderator has not removed, that is not a shared result card
 * and that was not written by the app.
 */
export const pickInscription = (
  comments: readonly CommentLike[],
  postId: string,
  appName: string
): Inscription | null => {
  let best: { text: string; by: string; score: number } | null = null;
  for (const c of comments) {
    if (c.removed || c.spam || c.parentId !== postId) continue;
    if (c.authorName.toLowerCase() === appName.toLowerCase()) continue;
    if (c.body.trimStart().startsWith('🏮')) continue;
    const line = plainLine(c.body);
    if (line.length < 3) continue;
    const text =
      line.length > MAX_LENGTH ? `${line.slice(0, MAX_LENGTH - 3)}...` : line;
    if (!best || c.score > best.score)
      best = { text, by: c.authorName, score: c.score };
  }
  return best ? { text: best.text, by: best.by } : null;
};

export const carveInscription = async (
  store: Store,
  day: number,
  inscription: Inscription
): Promise<void> => {
  await store.hSet(inscriptionKey(day), {
    text: inscription.text,
    by: inscription.by,
  });
};

export const inscriptionFor = async (
  store: Store,
  day: number
): Promise<Inscription | null> => {
  const raw = await store.hGetAll(inscriptionKey(day));
  return raw.text && raw.by ? { text: raw.text, by: raw.by } : null;
};
