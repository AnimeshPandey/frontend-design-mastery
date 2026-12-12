import { describe, expect, it } from "vitest";
import { cacheRun, createSpaNavigator } from "./memory-leaks.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("SpaNavigator", () => {
  it("retains listeners across navigations without cleanup", () => {
    const nav = createSpaNavigator();
    for (let i = 0; i < 10; i++) {
      nav.navigate(`p${i}`, {
        onMount({ addListener }) {
          addListener("window", "resize", () => {});
        },
      });
    }
    expect(nav.listenerCount).toBeGreaterThanOrEqual(10);
  });

  it("cleanup keeps listener growth flat and never negative", () => {
    const nav = createSpaNavigator();
    for (let i = 0; i < 10; i++) {
      nav.navigate(`p${i}`, {
        onMount({ addListener }) {
          addListener("window", "resize", () => {});
        },
        onUnmount() {},
      });
    }
    expect(nav.listenerCount).toBeLessThanOrEqual(1);
    expect(nav.listenerCount).toBeGreaterThanOrEqual(0);
  });

  it("dispose is idempotent", () => {
    const nav = createSpaNavigator();
    nav.navigate("a", {
      onMount({ addListener }) {
        addListener("window", "x", () => {});
      },
      onUnmount() {},
    });
    nav.dispose();
    nav.dispose();
    expect(nav.listenerCount).toBeGreaterThanOrEqual(0);
  });
});

describe("property: only pages without cleanup leak", () => {
  it("live listeners equal the current page's plus every earlier page that had no unmount", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const nav = createSpaNavigator();
      let leaked = 0;
      let current = 0;
      let currentCleans = true;
      for (let k = rng.int(1, 15); k > 0; k--) {
        if (!currentCleans) leaked += current;
        const count = rng.int(0, 5);
        const cleans = rng.next() < 0.5;
        nav.navigate(`p${k}`, {
          onMount(api) {
            for (let i = 0; i < count; i++) api.addListener("window", `e${i}`, () => {});
          },
          ...(cleans ? { onUnmount() {} } : {}),
        });
        current = count;
        currentCleans = cleans;
        expect(nav.listenerCount).toBe(leaked + current);
      }
      nav.dispose();
      expect(nav.listenerCount).toBe(leaked + (currentCleans ? 0 : current));
    }
  });
});

describe("cacheRun", () => {
  const keys = [1, 2, 1, 3, 4, 1];
  const sizes = [0, 10, 20, 30, 40];
  const policy = (p: Partial<{ maxEntries: number; maxKb: number; ttlS: number }>) => ({ maxEntries: Infinity, maxKb: Infinity, ttlS: Infinity, ...p });

  it("keeps everything when unbounded, evicts least recently used, or drops idle entries", () => {
    expect(cacheRun(keys, sizes, 100, policy({}))).toEqual({ hitPct: 33, endKb: 100, peakKb: 100 });
    expect(cacheRun(keys, sizes, 100, policy({ maxEntries: 2 }))).toEqual({ hitPct: 17, endKb: 50, peakKb: 70 });
    expect(cacheRun(keys, sizes, 100, policy({ ttlS: 150 }))).toEqual({ hitPct: 0, endKb: 50, peakKb: 70 });
  });
});
