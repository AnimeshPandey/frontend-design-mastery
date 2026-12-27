/** A least recently used cache, and memoisation that does not mix up its keys. */

export type Cache<K, V> = {
  get(key: K): V | undefined;
  set(key: K, value: V): void;
  has(key: K): boolean;
  delete(key: K): void;
  keys(): K[];
};

/** A `Map` iterates in insertion order, so re-inserting an entry makes it the newest. */
export function createLru<K, V>(capacity: number): Cache<K, V> {
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError("capacity must be a whole number of at least 1");
  const map = new Map<K, V>();
  return {
    get(key) {
      if (!map.has(key)) return undefined;
      const value = map.get(key)!;
      map.delete(key);
      map.set(key, value);
      return value;
    },
    set(key, value) {
      map.delete(key);
      map.set(key, value);
      if (map.size > capacity) map.delete(map.keys().next().value!);
    },
    has: (key) => map.has(key),
    delete: (key) => void map.delete(key),
    keys: () => [...map.keys()],
  };
}

/** The short answer: the arguments as JSON. Different calls can share a key. */
export function jsonKey(args: unknown[]): string {
  return JSON.stringify(args);
}

/** A key that keeps types apart and ignores the order of object properties. */
export function stableKey(value: unknown): string {
  if (value === undefined) return "u";
  if (value === null) return "null";
  if (typeof value === "number") return `n${Object.is(value, -0) ? "-0" : value}`;
  if (typeof value === "bigint") return `b${value}`;
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "boolean") return `${value}`;
  if (Array.isArray(value)) return `[${Array.from(value, stableKey).join(",")}]`;
  const proto = Object.getPrototypeOf(value);
  if (proto === Object.prototype || proto === null) {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableKey(record[k])}`)
      .join(",")}}`;
  }
  // A function, Map, Date or class instance has no honest text form.
  throw new TypeError(`cannot make a cache key from ${Object.prototype.toString.call(value)}`);
}

export function memoize<A extends unknown[], R>(
  fn: (...args: A) => R,
  { capacity = 100, key = stableKey as (args: unknown[]) => string } = {},
): (...args: A) => R {
  const cache = createLru<string, R>(capacity);
  return (...args) => {
    const id = key(args);
    if (cache.has(id)) return cache.get(id)!;
    const value = fn(...args);
    cache.set(id, value);
    return value;
  };
}


export function createTtlLru<K, V>(capacity: number, ttl: number, now: () => number): Cache<K, V> {
  const inner = createLru<K, { value: V; until: number }>(capacity);
  const live = (key: K) => {
    const entry = inner.get(key);
    if (entry && now() >= entry.until) {
      inner.delete(key);
      return undefined;
    }
    return entry;
  };
  return {
    get: (key) => live(key)?.value,
    set: (key, value) => inner.set(key, { value, until: now() + ttl }),
    has: (key) => live(key) !== undefined,
    delete: inner.delete,
    keys: inner.keys,
  };
}

export function memoizeAsync<A extends unknown[], R>(fn: (...args: A) => Promise<R>, capacity = 100): (...args: A) => Promise<R> {
  const cache = createLru<string, Promise<R>>(capacity);
  return (...args) => {
    const id = stableKey(args);
    const known = cache.get(id);
    if (known) return known;
    const pending = fn(...args);
    cache.set(id, pending);
    pending.catch(() => cache.delete(id));
    return pending;
  };
}
