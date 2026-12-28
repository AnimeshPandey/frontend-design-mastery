import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { backoffDelay, createClock, mapInBatches, mapLimit, retry, abortable } from "./concurrency-limits-and-retries.js";

async function timed(run: typeof mapLimit, durations: number[], limit: number) {
  const clock = createClock();
  let active = 0;
  let peak = 0;
  let end = 0;
  const done = run(durations, limit, async (ms, i) => {
    peak = Math.max(peak, ++active);
    await clock.sleep(ms);
    active--;
    return i;
  }).then((out) => {
    end = clock.now();
    return out;
  });
  await clock.run();
  return { out: await done, peak, end };
}

describe("mapLimit", () => {
  const durations = [40, 10, 10, 10, 40, 10, 10, 10];

  it("finishes sooner than batches at the same limit", async () => {
    expect((await timed(mapInBatches, durations, 4)).end).toBe(80);
    expect((await timed(mapLimit, durations, 4)).end).toBe(50);
  });

  it("starts nothing new after a failure", async () => {
    const started: number[] = [];
    const run = mapLimit([0, 1, 2, 3, 4, 5], 2, async (i) => {
      started.push(i);
      if (i === 1) throw new Error("boom");
      return i;
    });
    await expect(run).rejects.toThrow("boom");
    expect(started.length).toBeLessThan(6);
  });

  it("refuses a limit that would run nothing", async () => {
    await expect(mapLimit([1], 0, async (x) => x)).rejects.toBeInstanceOf(RangeError);
    expect(await mapLimit([], 3, async (x) => x)).toEqual([]);
  });

  it("property: keeps order and never exceeds the limit", async () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = mulberry32(seed);
      const items = Array.from({ length: rng.int(0, 12) }, () => rng.int(1, 9));
      const limit = rng.int(1, 5);
      const { out, peak } = await timed(mapLimit, items, limit);
      expect(out).toEqual(items.map((_, i) => i));
      expect(peak).toBe(Math.min(limit, items.length));
    }
  });
});

describe("retry", () => {
  const options = { base: 100, cap: 1000, random: () => 1, sleep: async () => {} };

  it("waits longer each time, up to the cap", () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => backoffDelay(n, options))).toEqual([100, 200, 400, 800, 1000, 1000]);
  });

  it("returns the first success and gives up after the last attempt", async () => {
    let calls = 0;
    const flaky = async () => {
      if (++calls < 3) throw new Error(`fail ${calls}`);
      return "ok";
    };
    expect(await retry(flaky, { ...options, attempts: 5 })).toBe("ok");
    calls = 0;
    await expect(retry(flaky, { ...options, attempts: 2 })).rejects.toThrow("fail 2");
  });

  it("does not repeat a failure that cannot succeed", async () => {
    let calls = 0;
    const bad = async () => {
      calls++;
      throw new Error("bad request");
    };
    await expect(retry(bad, { ...options, attempts: 5, shouldRetry: () => false })).rejects.toThrow("bad request");
    expect(calls).toBe(1);
  });

  it("stops when the caller has given up", async () => {
    const controller = new AbortController();
    const calls: number[] = [];
    const run = retry(
      async (n) => {
        calls.push(n);
        controller.abort(new Error("left the page"));
        throw new Error("down");
      },
      { ...options, attempts: 5, signal: controller.signal },
    );
    await expect(run).rejects.toThrow("left the page");
    expect(calls).toEqual([0]);
  });
});

describe("abortable", () => {
  it("ends a retry in the middle of its wait", async () => {
    const controller = new AbortController();
    let calls = 0;
    const done = retry(
      async () => {
        calls += 1;
        throw new Error("down");
      },
      { attempts: 5, base: 1000, cap: 1000, random: () => 1, sleep: (ms) => abortable(new Promise<void>(() => ms), controller.signal) },
    );
    await null;
    controller.abort(new Error("left the page"));
    await expect(done).rejects.toThrow("left the page");
    expect(calls).toBe(1);
  });
});
