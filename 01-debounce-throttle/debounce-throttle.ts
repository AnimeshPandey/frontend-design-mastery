/**
 * Debounce collapses a burst of calls into one after quiet time.
 * Throttle samples calls so at most one runs per interval.
 */
import type { Clock } from "../lib/clock.js";
import { realClock } from "../lib/clock.js";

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
