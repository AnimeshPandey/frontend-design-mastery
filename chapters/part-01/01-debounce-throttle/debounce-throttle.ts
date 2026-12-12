/**
 * Debounce collapses a burst of calls into one after quiet time.
 * Throttle samples calls so at most one runs per interval.
 */
import type { Clock } from "../../../lib/clock.js";
import { fakeClock, realClock } from "../../../lib/clock.js";
import type { Rng } from "../../../lib/rng.js";

export type Debounced<T extends unknown[]> = {
  (...args: T): void;
  cancel(): void;
  flush(): void;
};

export type DebounceOptions = {
  maxWait?: number;
  immediate?: boolean;
};

export function debounce<T extends unknown[]>(
  fn: (...args: T) => void,
  waitMs: number,
  clock: Clock = realClock(),
  options: DebounceOptions = {},
): Debounced<T> {
  if (waitMs < 0) throw new Error(`waitMs must be >= 0, got ${waitMs}`);
  const { maxWait, immediate = false } = options;
  let timer: number | undefined;
  let lastArgs: T | undefined;
  let burstStart: number | undefined;

  const cancel = () => {
    if (timer !== undefined) {
      clock.clearTimeout(timer);
      timer = undefined;
    }
  };

  const flush = () => {
    burstStart = undefined;
    if (lastArgs === undefined) return;
    const args = lastArgs;
    lastArgs = undefined;
    cancel();
    fn(...args);
  };

  const wrapped = ((...args: T) => {
    if (immediate) {
      const quiet = timer === undefined;
      cancel();
      timer = clock.setTimeout(() => {
        timer = undefined;
      }, waitMs);
      if (quiet) fn(...args);
      return;
    }
    lastArgs = args;
    burstStart ??= clock.now();
    const elapsed = clock.now() - burstStart;
    if (maxWait !== undefined && elapsed >= maxWait) {
      flush();
      return;
    }
    cancel();
    const delay = maxWait === undefined ? waitMs : Math.min(waitMs, maxWait - elapsed);
    timer = clock.setTimeout(() => {
      timer = undefined;
      flush();
    }, delay);
  }) as Debounced<T>;

  wrapped.cancel = () => {
    cancel();
    lastArgs = undefined;
    burstStart = undefined;
  };
  wrapped.flush = flush;
  return wrapped;
}

export type ThrottleOptions = {
  leading?: boolean;
  trailing?: boolean;
};

export type Throttled<T extends unknown[]> = {
  (...args: T): void;
  cancel(): void;
};

export function throttle<T extends unknown[]>(
  fn: (...args: T) => void,
  waitMs: number,
  options: ThrottleOptions = {},
  clock: Clock = realClock(),
): Throttled<T> {
  if (waitMs < 0) throw new Error(`waitMs must be >= 0, got ${waitMs}`);
  const leading = options.leading !== false;
  const trailing = options.trailing !== false;

  let lastInvokeAt: number | undefined;
  let timer: number | undefined;
  let pendingArgs: T | undefined;

  const invoke = (args: T) => {
    lastInvokeAt = clock.now();
    pendingArgs = undefined;
    fn(...args);
  };

  const scheduleTrailing = () => {
    if (!trailing || timer !== undefined || pendingArgs === undefined) return;
    const elapsed = lastInvokeAt === undefined ? waitMs : clock.now() - lastInvokeAt;
    const delay = Math.max(0, waitMs - elapsed);
    timer = clock.setTimeout(() => {
      timer = undefined;
      if (pendingArgs !== undefined) invoke(pendingArgs);
    }, delay);
  };

  const cancel = () => {
    if (timer !== undefined) {
      clock.clearTimeout(timer);
      timer = undefined;
    }
    pendingArgs = undefined;
  };

  const wrapped = ((...args: T) => {
    pendingArgs = args;
    const now = clock.now();
    const due =
      lastInvokeAt === undefined || now - lastInvokeAt >= waitMs;

    if (due) {
      if (timer !== undefined) {
        clock.clearTimeout(timer);
        timer = undefined;
      }
      if (leading || lastInvokeAt !== undefined) {
        invoke(args);
        return;
      }
      // First call with leading:false — mark window start, wait for trailing.
      lastInvokeAt = now;
      scheduleTrailing();
      return;
    }

    scheduleTrailing();
  }) as Throttled<T>;

  wrapped.cancel = cancel;
  return wrapped;
}

// Human typing: short gaps, and a pause of 0.8-4 s before about 6% of keys.
export function typing(rng: Rng, ms: number): number[] {
  const keys: number[] = [];
  for (let t = 0; t < ms; ) {
    keys.push(Math.round(t));
    t += rng.next() < 0.06 ? 800 + rng.next() * 3_200 : 60 - Math.log(1 - rng.next()) * 120;
  }
  return keys;
}

export const AUTOSAVE = [
  { how: "save on every keystroke", kind: "every", wait: 0 },
  { how: "debounce 1 s", kind: "debounce", wait: 1_000 },
  { how: "debounce 3 s", kind: "debounce", wait: 3_000 },
  { how: "throttle 5 s, leading and trailing", kind: "throttle", wait: 5_000 },
] as const;
export type Autosave = (typeof AUTOSAVE)[number];

const atOrBefore = (xs: number[], t: number) => {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid]! <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

// A crash every 100 ms of the session loses the keys typed since the last save.
export function autosave(keys: number[], a: Autosave) {
  const c = fakeClock(0);
  const saves: number[] = [];
  const save = () => {
    saves.push(c.now());
  };
  const handler = a.kind === "every" ? save : a.kind === "debounce" ? debounce(save, a.wait, c) : throttle(save, a.wait, {}, c);
  for (const t of keys) {
    c.advance(t - c.now());
    handler();
  }
  c.runAll();
  let total = 0;
  let worst = 0;
  let crashes = 0;
  for (let t = 0; t <= keys.at(-1)!; t += 100) {
    const i = atOrBefore(saves, t);
    const saved = i === 0 ? 0 : atOrBefore(keys, saves[i - 1]!);
    const lost = atOrBefore(keys, t) - saved;
    total += lost;
    worst = Math.max(worst, lost);
    crashes++;
  }
  return { saves: saves.length, meanLost: Math.round((total / crashes) * 10) / 10, worstLost: worst };
}
