import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../lib/clock.js";
import { createTypeahead } from "./typeahead.js";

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
