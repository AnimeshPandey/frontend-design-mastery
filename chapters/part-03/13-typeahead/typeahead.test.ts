import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";
import { CACHES, createTypeahead, typeaheadCost } from "./typeahead.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("createTypeahead", () => {
  it("latest-wins: only the final query paints after a burst", async () => {
    const clock = fakeClock();
    const painted: string[] = [];
    let started = 0;
    const ta = createTypeahead({
      debounceMs: 30,
      clock,
      search: async (query, signal) => {
        started++;
        await new Promise<void>((resolve, reject) => {
          const t = clock.setTimeout(resolve, 40);
          signal.addEventListener(
            "abort",
            () => {
              clock.clearTimeout(t);
              reject(new DOMException("Aborted", "AbortError"));
            },
            { once: true },
          );
        });
        return [`${query}`];
      },
      onResults: (q) => painted.push(q),
    });

    ta.input("a");
    clock.advance(10);
    ta.input("ab");
    clock.advance(10);
    ta.input("abc");
    clock.advance(30);
    await settle(
      clock,
      (async () => {
        while (ta.pending) {
          clock.advance(1);
          await Promise.resolve();
        }
      })(),
      5000,
    );

    expect(painted).toEqual(["abc"]);
    expect(ta.lastQuery).toBe("abc");
    expect(started).toBe(1);
    ta.dispose();
  });

  it("dispose aborts pending work", async () => {
    const clock = fakeClock();
    let aborted = false;
    const ta = createTypeahead({
      debounceMs: 0,
      clock,
      search: async (_q, signal) => {
        await new Promise<void>((resolve, reject) => {
          const t = clock.setTimeout(resolve, 100);
          signal.addEventListener(
            "abort",
            () => {
              aborted = true;
              clock.clearTimeout(t);
              reject(new DOMException("Aborted", "AbortError"));
            },
            { once: true },
          );
        });
        return [];
      },
    });
    ta.input("x");
    clock.advance(0);
    await Promise.resolve();
    ta.dispose();
    clock.advance(100);
    expect(aborted).toBe(true);
  });

  it("serves repeated queries from cache", async () => {
    const clock = fakeClock();
    let network = 0;
    const ta = createTypeahead({
      debounceMs: 10,
      clock,
      cache: new Map(),
      search: async (q) => {
        network++;
        await new Promise<void>((r) => clock.setTimeout(r, 5));
        return [q];
      },
    });
    ta.input("hi");
    clock.advance(10);
    await settle(
      clock,
      (async () => {
        while (ta.pending) {
          clock.advance(1);
          await Promise.resolve();
        }
      })(),
      1000,
    );
    ta.input("hi");
    clock.advance(10);
    await settle(
      clock,
      (async () => {
        while (ta.pending) {
          clock.advance(1);
          await Promise.resolve();
        }
      })(),
      1000,
    );
    expect(network).toBe(1);
    expect(ta.cacheHits).toBe(1);
    ta.dispose();
  });
});

describe("property: the screen always shows the last query typed", () => {
  it("over random typing with cache hits and slow searches, the final paint matches the final input", async () => {
    for (let seed = 0; seed < 60; seed++) {
      const rng = mulberry32(seed);
      const clock = fakeClock();
      const painted: string[] = [];
      const ta = createTypeahead({
        debounceMs: 30,
        clock,
        search: async (query, signal) => {
          await new Promise<void>((resolve, reject) => {
            const t = clock.setTimeout(resolve, rng.int(5, 80));
            signal.addEventListener("abort", () => {
              clock.clearTimeout(t);
              reject(new DOMException("Aborted", "AbortError"));
            }, { once: true });
          });
          return [`results for ${query}`];
        },
        onResults: (q, r) => {
          expect(r).toEqual([`results for ${q}`]);
          painted.push(q);
        },
      });
      let last = "";
      for (let k = rng.int(2, 10); k > 0; k--) {
        last = ["a", "ab", "abc", "b"][rng.int(0, 3)]!;
        ta.input(last);
        clock.advance(rng.int(0, 60));
        await Promise.resolve();
      }
      await settle(clock, (async () => {
        clock.advance(40);
        while (ta.pending) {
          clock.advance(1);
          await Promise.resolve();
        }
        await Promise.resolve();
      })(), 10_000);
      expect(ta.lastQuery).toBe(last);
      expect(painted.at(-1)).toBe(last);
      ta.dispose();
    }
  });
});

describe("typeaheadCost", () => {
  it("answers retypes from an exact cache and longer queries from a complete shorter result", () => {
    const names = ["aaa", "aab", "abc"];
    const users = [[["ab", "aa", "aa", "aab"]]];
    expect(CACHES.map((c) => typeaheadCost(names, users, c))).toEqual([
      { queries: 4, requests: 4, kb: 1.8, localPct: 0 },
      { queries: 4, requests: 3, kb: 1.3, localPct: 25 },
      { queries: 4, requests: 2, kb: 0.9, localPct: 50 },
      { queries: 4, requests: 1, kb: 40, localPct: 75 },
    ]);
  });
});
