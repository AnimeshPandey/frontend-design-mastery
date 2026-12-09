/** Injectable clocks so demos and tests stay deterministic. */

export type Clock = {
  now(): number;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
};

export function realClock(): Clock {
  return {
    now: () => Date.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id) => clearTimeout(id),
  };
}

type Timer = { id: number; when: number; fn: () => void };

export type FakeClock = Clock & {
  advance(ms: number): void;
  runAll(): void;
};

export function fakeClock(startMs = 0): FakeClock {
  let now = startMs;
  let nextId = 1;
  const timers: Timer[] = [];

  const api: FakeClock = {
    now: () => now,
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.push({ id, when: now + Math.max(0, ms), fn });
      return id;
    },
    clearTimeout(id) {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
    advance(ms) {
      const target = now + Math.max(0, ms);
      while (true) {
        timers.sort((a, b) => a.when - b.when);
        const next = timers[0];
        if (!next || next.when > target) break;
        timers.shift();
        now = next.when;
        next.fn();
      }
      now = target;
    },
    runAll() {
      while (timers.length > 0) {
        timers.sort((a, b) => a.when - b.when);
        const next = timers.shift()!;
        now = next.when;
        next.fn();
      }
    },
  };
  return api;
}

/**
 * Advance time while draining microtasks so `await` chains can schedule the next timer.
 * Needed when fake timeouts resolve Promises that then start more work.
 */
export async function advanceAsync(clock: FakeClock, ms: number): Promise<void> {
  const target = clock.now() + Math.max(0, ms);
  while (clock.now() < target) {
    const step = Math.min(10, target - clock.now());
    clock.advance(step);
    await Promise.resolve();
  }
  await Promise.resolve();
}

/** Keep advancing until `work` settles, or `maxMs` elapses on the fake clock. */
export async function settle<T>(
  clock: FakeClock,
  work: Promise<T>,
  maxMs: number,
): Promise<T> {
  let done = false;
  let value: T | undefined;
  let error: unknown;
  work.then(
    (v) => {
      done = true;
      value = v;
    },
    (e) => {
      done = true;
      error = e;
    },
  );
  const start = clock.now();
  while (!done && clock.now() - start <= maxMs) {
    // 1ms steps so Promise continuations can schedule the next timeout on the true "now".
    clock.advance(1);
    await Promise.resolve();
  }
  if (!done) {
    await new Promise<void>((r) => setImmediate(r));
  }
  if (!done) throw new Error(`settle timed out after ${maxMs}ms on fake clock`);
  if (error !== undefined) throw error;
  return value as T;
}
