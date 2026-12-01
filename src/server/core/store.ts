// The slice of the Devvit Redis client that the game uses. Keeping it this
// small lets the same game code run on Reddit's Redis, in unit tests and in
// the local preview server.

export type ZMember = { member: string; score: number };

export type Store = {
  hGet(key: string, field: string): Promise<string | undefined>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hMGet(key: string, fields: string[]): Promise<(string | null)[]>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<number>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
  hLen(key: string): Promise<number>;
  hDel(key: string, fields: string[]): Promise<number>;
  del(...keys: string[]): Promise<void>;
  zAdd(key: string, ...members: ZMember[]): Promise<number>;
  zIncrBy(key: string, member: string, value: number): Promise<number>;
  zScore(key: string, member: string): Promise<number | undefined>;
  zRank(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
  zRange(
    key: string,
    start: number,
    stop: number,
    options?: { reverse?: boolean; by: 'rank' | 'score' | 'lex' }
  ): Promise<ZMember[]>;
};

/** In-memory Store for tests and the local preview. Not used on Reddit. */
export const createMemoryStore = (): Store => {
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();
  const hash = (key: string): Map<string, string> => {
    let h = hashes.get(key);
    if (!h) hashes.set(key, (h = new Map()));
    return h;
  };
  const zset = (key: string): Map<string, number> => {
    let z = zsets.get(key);
    if (!z) zsets.set(key, (z = new Map()));
    return z;
  };
  const sorted = (key: string): ZMember[] =>
    [...zset(key)]
      .map(([member, score]) => ({ member, score }))
      .sort((a, b) => a.score - b.score || (a.member < b.member ? -1 : 1));

  return {
    hGet: async (key, field) => hash(key).get(field),
    hGetAll: async (key) => Object.fromEntries(hash(key)),
    hMGet: async (key, fields) => fields.map((f) => hash(key).get(f) ?? null),
    hSet: async (key, fieldValues) => {
      let added = 0;
      for (const [f, v] of Object.entries(fieldValues)) {
        if (!hash(key).has(f)) added++;
        hash(key).set(f, v);
      }
      return added;
    },
    hSetNX: async (key, field, value) => {
      if (hash(key).has(field)) return 0;
      hash(key).set(field, value);
      return 1;
    },
    hIncrBy: async (key, field, value) => {
      const next = Number(hash(key).get(field) ?? '0') + value;
      hash(key).set(field, String(next));
      return next;
    },
    hLen: async (key) => hash(key).size,
    hDel: async (key, fields) => {
      let removed = 0;
      for (const f of fields) if (hash(key).delete(f)) removed++;
      return removed;
    },
    del: async (...keys) => {
      for (const key of keys) {
        hashes.delete(key);
        zsets.delete(key);
      }
    },
    zAdd: async (key, ...members) => {
      let added = 0;
      for (const { member, score } of members) {
        if (!zset(key).has(member)) added++;
        zset(key).set(member, score);
      }
      return added;
    },
    zIncrBy: async (key, member, value) => {
      const next = (zset(key).get(member) ?? 0) + value;
      zset(key).set(member, next);
      return next;
    },
    zScore: async (key, member) => zset(key).get(member),
    zRank: async (key, member) => {
      const at = sorted(key).findIndex((m) => m.member === member);
      return at < 0 ? undefined : at;
    },
    zCard: async (key) => zset(key).size,
    zRange: async (key, start, stop, options) => {
      const all = sorted(key);
      if (options?.reverse) all.reverse();
      const end = stop < 0 ? all.length + stop + 1 : stop + 1;
      return all.slice(start, end);
    },
  };
};
