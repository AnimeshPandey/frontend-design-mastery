import { describe, expect, it } from "vitest";
import { HTML_STRATEGIES, createServiceWorkerModel, htmlLoad } from "./service-worker-cache.js";
import { mulberry32 } from "../../../lib/rng.js";
import type { CacheStrategy } from "./service-worker-cache.js";

describe("ServiceWorkerModel", () => {
  it("cache-first hits precache", () => {
    const sw = createServiceWorkerModel();
    sw.install("v1", ["/a"]);
    sw.activate({ skipWaiting: true });
    expect(sw.navigate("/a").from).toBe("cache");
    expect(sw.navigate("/b").from).toBe("network");
    expect(sw.hitRatio()).toBeCloseTo(0.5);
  });

  it("skipWaiting promotes waiting worker", () => {
    const sw = createServiceWorkerModel({ initialClients: 2 });
    sw.install("v1", ["/"]);
    sw.activate({ skipWaiting: true });
    sw.install("v2", ["/"]);
    expect(sw.waitingVersion()).toBe("v2");
    sw.activate({ skipWaiting: true });
    expect(sw.activeVersion()).toBe("v2");
    expect(sw.waitingVersion()).toBeNull();
  });
});

describe("property: every navigation is a hit or a miss", () => {
  it("counts add up, network-first always goes to the network, and a repeat under cache-first hits", () => {
    const strategies: CacheStrategy[] = ["cache-first", "network-first", "stale-while-revalidate"];
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const sw = createServiceWorkerModel();
      sw.install("v1", Array.from({ length: rng.int(0, 4) }, (_, i) => `/p${i}`));
      sw.activate();
      const n = rng.int(1, 30);
      for (let k = 0; k < n; k++) {
        const url = `/p${rng.int(0, 7)}`;
        const strategy = strategies[rng.int(0, 2)]!;
        const res = sw.navigate(url, strategy);
        if (strategy === "network-first") expect(res.from).toBe("network");
        if (strategy !== "network-first") expect(sw.navigate(url, "cache-first").from).toBe("cache");
      }
      expect(sw.hitRatio()).toBeGreaterThanOrEqual(0);
      expect(sw.hitRatio()).toBeLessThanOrEqual(1);
      expect(sw.hitRatio()).toBeCloseTo(sw.hits() / (sw.hits() + sw.misses()), 12);
    }
  });
});

describe("htmlLoad", () => {
  it("times the HTML for each strategy on a good, a lie-fi and a slow network", () => {
    const cases = [
      { net: "good" as const, netMs: 300, cold: true, afterRelease: false },
      { net: "lie-fi" as const, netMs: 30_000, cold: true, afterRelease: true },
      { net: "slow" as const, netMs: 2950, cold: true, afterRelease: false },
    ];
    expect(HTML_STRATEGIES.map((x) => cases.map((c) => htmlLoad(c, x).ms))).toEqual([
      [300, 30_000, 2950],
      [360, 30_080, 3010],
      [360, 3080, 3010],
      [300, 3080, 2950],
      [80, 80, 80],
    ]);
    expect(htmlLoad(cases[1]!, HTML_STRATEGIES[0]).from).toBe("error");
  });
});
