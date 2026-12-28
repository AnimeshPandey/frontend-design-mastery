import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { all, allByLength, allByPush, race, allOrAbort } from "./promise-combinators.js";

/** A promise that settles only when told to, so a test chooses the order. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** Where a promise stands after the pending callbacks have run. */
function watch(promise: Promise<unknown>): () => Promise<string> {
  let seen = "pending";
  promise.then(
    (value) => (seen = `fulfilled ${JSON.stringify(value)}`),
    (error: Error) => (seen = `rejected ${error.message}`),
  );
  return async () => {
    for (let i = 0; i < 20; i++) await null;
    return seen;
  };
}

describe("all", () => {
  it("keeps input order whatever finishes first", async () => {
    const [a, b] = [deferred<string>(), deferred<string>()];
    const right = all([a.promise, b.promise]);
    const push = allByPush([a.promise, b.promise]);
    b.resolve("b");
    a.resolve("a");
    expect(await right).toEqual(["a", "b"]);
    expect(await push).toEqual(["b", "a"]);
  });

  it("waits for every input, even when the last one finishes first", async () => {
    const [a, b] = [deferred<string>(), deferred<string>()];
    const early = watch(allByLength([a.promise, b.promise]));
    const right = watch(all([a.promise, b.promise]));
    b.resolve("b");
    expect(await early()).toBe('fulfilled [null,"b"]');
    expect(await right()).toBe("pending");
  });

  it("answers an empty list at once", async () => {
    expect(await watch(all([]))()).toBe("fulfilled []");
    expect(await watch(allByPush([]))()).toBe("pending");
    expect(await watch(allByLength([]))()).toBe("pending");
  });

  it("rejects with the first rejection and accepts plain values and sets", async () => {
    const [a, b] = [deferred<number>(), deferred<number>()];
    const failing = watch(all([a.promise, 2, b.promise]));
    b.reject(new Error("second"));
    a.reject(new Error("first"));
    expect(await failing()).toBe("rejected second");
    expect(await all(new Set([1, 2]))).toEqual([1, 2]);
  });
});

describe("race", () => {
  it("takes the first to settle and never settles for no inputs", async () => {
    const [a, b] = [deferred<string>(), deferred<string>()];
    const first = race([a.promise, b.promise]);
    b.resolve("b");
    a.resolve("a");
    expect(await first).toBe("b");
    expect(await watch(race([]))()).toBe("pending");
    expect(await watch(Promise.race([]))()).toBe("pending");
  });
});

it("property: all matches Promise.all for any settle order", async () => {
  for (let seed = 1; seed <= 80; seed++) {
    const rng = mulberry32(seed);
    const items = Array.from({ length: rng.int(0, 6) }, () => deferred<number>());
    const failures = items.map(() => rng.next() < 0.2);
    const promises = items.map((d) => d.promise);
    const mine = watch(all(promises));
    const theirs = watch(Promise.all(promises));
    const order = items.map((_, i) => ({ i, at: rng.next() })).sort((x, y) => x.at - y.at);
    for (const { i } of order) {
      if (failures[i]) items[i]!.reject(new Error(`no ${i}`));
      else items[i]!.resolve(i);
      await null;
    }
    expect(await mine()).toBe(await theirs());
  }
});

describe("allOrAbort", () => {
  it("tells the other tasks to stop, with the failure as the reason", async () => {
    let reason: unknown;
    const slow = (signal: AbortSignal) =>
      new Promise<number>(() => signal.addEventListener("abort", () => (reason = signal.reason)));
    const failing = () => Promise.reject<number>(new Error("no"));
    await expect(allOrAbort([slow, failing])).rejects.toThrow("no");
    expect((reason as Error).message).toBe("no");
  });

  it("handles a task that throws before it returns a promise", async () => {
    let stopped = false;
    const slow = (signal: AbortSignal) =>
      new Promise<number>((_, reject) => signal.addEventListener("abort", () => ((stopped = true), reject(signal.reason))));
    const broken = (): Promise<number> => {
      throw new Error("at once");
    };
    await expect(allOrAbort([slow, broken])).rejects.toThrow("at once");
    expect(stopped).toBe(true);
  });
});
