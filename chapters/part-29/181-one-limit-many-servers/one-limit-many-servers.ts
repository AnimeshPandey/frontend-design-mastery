export interface Request {
  at: number; // seconds
  server: number;
}

export interface Limit {
  max: number;
  windowSeconds: number;
}

/** Decides for a batch of requests that arrive in the same instant. */
export type Limiter = (batch: Request[]) => boolean[];

/** Each server counts for itself, in fixed windows. */
export function perServer({ max, windowSeconds }: Limit): Limiter {
  const counts = new Map<string, number>();
  return (batch) =>
    batch.map(({ at, server }) => {
      const key = `${server}:${Math.floor(at / windowSeconds)}`;
      const used = counts.get(key) ?? 0;
      if (used >= max) return false;
      counts.set(key, used + 1);
      return true;
    });
}

/** One shared counter for each window, raised and compared in one step. */
export function sharedWindow({ max, windowSeconds }: Limit): Limiter {
  const counts = new Map<number, number>();
  return (batch) =>
    batch.map(({ at }) => {
      const window = Math.floor(at / windowSeconds);
      const used = (counts.get(window) ?? 0) + 1;
      counts.set(window, used);
      return used <= max;
    });
}

/** A shared counter that is read first and written afterwards: everyone in the batch reads the same number. */
export function readThenWrite({ max, windowSeconds }: Limit): Limiter {
  const counts = new Map<number, number>();
  return (batch) => {
    const read = batch.map(({ at }) => counts.get(Math.floor(at / windowSeconds)) ?? 0);
    return batch.map(({ at }, i) => {
      if (read[i]! >= max) return false;
      counts.set(Math.floor(at / windowSeconds), read[i]! + 1);
      return true;
    });
  };
}

/** Remembers when each allowed request happened, and counts the last window exactly. */
export function slidingLog({ max, windowSeconds }: Limit): Limiter {
  let allowed: number[] = [];
  return (batch) =>
    batch.map(({ at }) => {
      allowed = allowed.filter((t) => t > at - windowSeconds);
      if (allowed.length >= max) return false;
      allowed.push(at);
      return true;
    });
}

/** Holds up to `max` tokens and gets them back evenly over the window. */
export function tokenBucket({ max, windowSeconds }: Limit): Limiter {
  let tokens = max;
  let last = 0;
  return (batch) =>
    batch.map(({ at }) => {
      tokens = Math.min(max, tokens + ((at - last) * max) / windowSeconds);
      last = at;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    });
}

export const LIMITERS = {
  "one counter in each server": perServer,
  "shared, read then write": readThenWrite,
  "shared window, one step": sharedWindow,
  "shared sliding log": slidingLog,
  "shared token bucket": tokenBucket,
} satisfies Record<string, (limit: Limit) => Limiter>;

/** `count` requests at once, spread over the servers in turn. */
export function burst(at: number, count: number, servers = 4): Request[] {
  return Array.from({ length: count }, (_, i) => ({ at, server: i % servers }));
}

export function allowsSliding(c: { previous: number; current: number; elapsed: number; max: number; windowSeconds: number }): boolean {
  return c.previous * (1 - c.elapsed / c.windowSeconds) + c.current < c.max;
}

export function retryAfter(b: { tokens: number; max: number; windowSeconds: number }): number {
  return b.tokens >= 1 ? 0 : Math.ceil(((1 - b.tokens) * b.windowSeconds) / b.max);
}
