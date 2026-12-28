/** Run many async tasks a few at a time, and try the failed ones again without piling on. */

export type Clock = {
  now(): number;
  sleep(ms: number): Promise<void>;
  /** Run every pending timer in time order. */
  run(): Promise<void>;
};

/** Virtual time, so a test or demo gets the same numbers on every machine. */
export function createClock(): Clock {
  let time = 0;
  const timers: { at: number; wake: () => void }[] = [];
  const flush = async () => {
    for (let i = 0; i < 100; i++) await null;
  };
  return {
    now: () => time,
    sleep: (ms) => new Promise((wake) => timers.push({ at: time + ms, wake })),
    async run() {
      await flush();
      while (timers.length) {
        timers.sort((a, b) => a.at - b.at);
        const next = timers.shift()!;
        time = next.at;
        next.wake();
        await flush();
      }
    },
  };
}

type Task<T, R> = (item: T, index: number) => Promise<R>;

/** The short answer: fixed groups. Each group waits for its slowest member. */
export async function mapInBatches<T, R>(items: readonly T[], size: number, task: Task<T, R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map((item, j) => task(item, i + j)))));
  }
  return out;
}

/** A pool: `limit` workers, each taking the next item as soon as it is free. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, task: Task<T, R>): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError("limit must be a whole number of at least 1");
  const out = new Array<R>(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const i = next++;
      try {
        out[i] = await task(items[i]!, i);
      } catch (error) {
        failed = true; // the other workers finish what they hold and take no more
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export type Backoff = { base: number; cap: number; random: () => number };

/** "Full jitter": a random wait between zero and the exponential ceiling. */
export function backoffDelay(attempt: number, { base, cap, random }: Backoff): number {
  return random() * Math.min(cap, base * 2 ** attempt);
}

export type RetryOptions = Backoff & {
  attempts: number;
  sleep: (ms: number) => Promise<void>;
  shouldRetry?: (error: unknown) => boolean;
  signal?: AbortSignal;
};

export async function retry<R>(task: (attempt: number) => Promise<R>, options: RetryOptions): Promise<R> {
  const { attempts, sleep, shouldRetry = () => true, signal } = options;
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await task(attempt);
    } catch (error) {
      if (attempt + 1 >= attempts || !shouldRetry(error)) throw error;
      await sleep(backoffDelay(attempt, options));
    }
  }
}

/** Stop waiting as soon as the signal aborts. The timer behind `wait` still fires, unheard. */
export function abortable(wait: Promise<void>, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    const done = () => signal.removeEventListener("abort", stop);
    // Watch `wait` first, so its own failure is never left unhandled.
    wait.then(
      () => (done(), resolve()),
      (error) => (done(), reject(error)),
    );
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
  });
}



export function mapLimitSettled<T, R>(items: readonly T[], limit: number, task: Task<T, R>): Promise<PromiseSettledResult<R>[]> {
  return mapLimit(items, limit, async (item, i): Promise<PromiseSettledResult<R>> => {
    try {
      return { status: "fulfilled", value: await task(item, i) };
    } catch (reason) {
      return { status: "rejected", reason };
    }
  });
}

export async function retryWithin<R>(
  task: (attempt: number) => Promise<R>,
  options: Backoff & { budget: number; now: () => number; sleep: (ms: number) => Promise<void> },
): Promise<R> {
  const deadline = options.now() + options.budget;
  for (let attempt = 0; ; attempt++) {
    try {
      return await task(attempt);
    } catch (error) {
      const wait = backoffDelay(attempt, options);
      if (options.now() + wait > deadline) throw error;
      await options.sleep(wait);
    }
  }
}
