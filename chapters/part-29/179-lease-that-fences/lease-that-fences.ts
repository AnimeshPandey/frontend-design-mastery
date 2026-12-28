export type Guard = "lock only" | "check first" | "fence writes" | "fence reads" | "compare and set";

export type Schedule = "A pauses before its check" | "A pauses after its check" | "A wakes after its check, while B works";

export const GUARDS: Guard[] = ["lock only", "check first", "fence writes", "fence reads", "compare and set"];
export const SCHEDULES: Schedule[] = ["A pauses before its check", "A pauses after its check", "A wakes after its check, while B works"];

/** A lock that expires. Every successful acquire gets a higher number, the fencing token. */
export class LeaseService {
  now = 0;
  private owner = "";
  private until = 0;
  private token = 0;

  constructor(readonly ttl = 10) {}

  acquire(owner: string): number | null {
    if (this.owner !== "" && this.now < this.until) return null;
    this.owner = owner;
    this.until = this.now + this.ttl;
    this.token += 1;
    return this.token;
  }

  holds(token: number): boolean {
    return token === this.token && this.owner !== "" && this.now < this.until;
  }

  release(token: number): void {
    if (token === this.token) this.owner = "";
  }
}

export interface Seen {
  total: number;
  version: number;
}

/** The thing the lock protects: a running total. It may or may not look at what it is given. */
export class Store {
  total = 0;
  private version = 0;
  private floor = 0;

  constructor(private readonly guard: Guard) {}

  read(token: number): Seen {
    if (this.guard === "fence reads") this.floor = Math.max(this.floor, token);
    return { total: this.total, version: this.version };
  }

  write(total: number, token: number, seen: Seen): boolean {
    const fenced = this.guard === "fence writes" || this.guard === "fence reads";
    if (fenced && token < this.floor) return false;
    if (this.guard === "compare and set" && seen.version !== this.version) return false;
    this.floor = Math.max(this.floor, token);
    this.total = total;
    this.version += 1;
    return true;
  }
}

/** One worker: take the lease, read the total, add an amount, write it back. */
export class Job {
  private token = 0;
  private seen: Seen = { total: 0, version: 0 };

  constructor(
    private readonly name: string,
    private readonly amount: number,
    private readonly leases: LeaseService,
    private readonly store: Store,
    private readonly guard: Guard,
  ) {}

  start(): void {
    const token = this.leases.acquire(this.name);
    if (token === null) throw new Error(`${this.name} could not take the lease`);
    this.token = token;
    this.seen = this.store.read(token);
  }

  /** The "am I still the holder?" question a careful worker asks before writing. */
  check(): boolean {
    return this.guard !== "check first" || this.leases.holds(this.token);
  }

  commit(): boolean {
    const ok = this.store.write(this.seen.total + this.amount, this.token, this.seen);
    this.leases.release(this.token);
    return ok;
  }

  run(): boolean {
    this.start();
    return this.check() && this.commit();
  }
}

/**
 * A adds 100 and B adds 200. A stops for longer than its lease. A refused worker starts again,
 * so the right total is always 300.
 */
export function play(guard: Guard, schedule: Schedule): number {
  const leases = new LeaseService();
  const store = new Store(guard);
  const a = new Job("A", 100, leases, store, guard);
  const b = new Job("B", 200, leases, store, guard);
  const pause = () => {
    leases.now += leases.ttl + 5;
  };

  a.start();
  if (schedule === "A pauses before its check") {
    pause();
    b.run();
    if (!(a.check() && a.commit())) a.run();
    return store.total;
  }

  const passed = a.check();
  pause();
  if (schedule === "A pauses after its check") {
    b.run();
    if (!(passed && a.commit())) a.run();
    return store.total;
  }

  b.start();
  const aWrote = passed && a.commit();
  const bWrote = b.check() && b.commit();
  if (!aWrote) a.run();
  if (!bWrote) b.run();
  return store.total;
}

export function admit(writes: Array<{ key: string; token: number }>): boolean[] {
  const floor = new Map<string, number>();
  return writes.map(({ key, token }) => {
    if (token < (floor.get(key) ?? -Infinity)) return false;
    floor.set(key, token);
    return true;
  });
}

export function replayLeases(log: Array<{ op: string; owner: string; at: number }>, ttl: number): Array<number | boolean | null> {
  let owner = "";
  let until = 0;
  let token = 0;
  return log.map((e) => {
    const live = owner !== "" && e.at < until;
    if (e.op === "acquire") {
      if (live) return null;
      owner = e.owner;
      until = e.at + ttl;
      token += 1;
      return token;
    }
    if (!live || owner !== e.owner) return false;
    if (e.op === "renew") until = e.at + ttl;
    else owner = "";
    return true;
  });
}
