export type Policy = "plain" | "single flight" | "single flight and generations";

export const POLICIES: Policy[] = ["plain", "single flight", "single flight and generations"];

/** A database whose replies wait until the test says so. The value is read when the query is made. */
export class Database {
  reads = 0;
  private rows = new Map<string, string>();
  private waiting: Array<(fail: boolean) => void> = [];

  write(key: string, value: string): void {
    this.rows.set(key, value);
  }

  read(key: string): Promise<string> {
    this.reads += 1;
    const seen = this.rows.get(key) ?? "";
    return new Promise((resolve, reject) => {
      this.waiting.push((fail) => (fail ? reject(new Error("database unavailable")) : resolve(seen)));
    });
  }

  /** Reply to everything waiting, newest first, so the oldest query is the slow one. */
  answer(fail = false): void {
    for (const reply of this.waiting.splice(0).reverse()) reply(fail);
  }
}

/** Cache aside: look in the cache, and on a miss read the database and keep the answer. */
export class Cache {
  private entries = new Map<string, string>();
  private loading = new Map<string, Promise<string>>();
  private generations = new Map<string, number>();

  constructor(
    private readonly db: Database,
    private readonly policy: Policy,
  ) {}

  get(key: string): Promise<string> {
    const hit = this.entries.get(key);
    if (hit !== undefined) return Promise.resolve(hit);

    const shared = this.loading.get(key);
    if (shared) return shared;

    const guarded = this.policy === "single flight and generations";
    const born = this.generations.get(key) ?? 0;
    const load: Promise<string> = this.db
      .read(key)
      .then((value) => {
        if (!guarded || (this.generations.get(key) ?? 0) === born) this.entries.set(key, value);
        return value;
      })
      .finally(() => {
        // A failed load must be forgotten too, or every later caller gets the same error.
        if (this.loading.get(key) === load) this.loading.delete(key);
      });
    if (this.policy !== "plain") this.loading.set(key, load);
    return load;
  }

  /** Call after the database has been written. */
  invalidate(key: string): void {
    this.entries.delete(key);
    if (this.policy !== "single flight and generations") return;
    this.generations.set(key, (this.generations.get(key) ?? 0) + 1);
    this.loading.delete(key);
  }
}

export async function stampede(policy: Policy, callers: number): Promise<number> {
  const db = new Database();
  db.write("price", "10");
  const cache = new Cache(db, policy);
  const all = Array.from({ length: callers }, () => cache.get("price"));
  db.answer();
  await Promise.all(all);
  return db.reads;
}

/** A read is in flight, the price changes, then another caller arrives before the replies. */
export async function writeDuringRead(policy: Policy): Promise<{ lateReader: string; cached: string }> {
  const db = new Database();
  db.write("price", "10");
  const cache = new Cache(db, policy);

  const early = cache.get("price");
  db.write("price", "12");
  cache.invalidate("price");
  const late = cache.get("price");
  db.answer();
  await early;
  const lateReader = await late;

  const after = cache.get("price");
  db.answer();
  return { lateReader, cached: await after };
}

export function coalesce(load: (key: string) => Promise<string>): (key: string) => Promise<string> {
  const running = new Map<string, Promise<string>>();
  return (key) => {
    let call = running.get(key);
    if (!call) {
      call = load(key).finally(() => running.delete(key));
      running.set(key, call);
    }
    return call;
  };
}

export function freshness(e: { storedAt: number; now: number; maxAge: number; staleWhileRevalidate: number }): "fresh" | "stale" | "gone" {
  const age = e.now - e.storedAt;
  if (age < e.maxAge) return "fresh";
  return age < e.maxAge + e.staleWhileRevalidate ? "stale" : "gone";
}
