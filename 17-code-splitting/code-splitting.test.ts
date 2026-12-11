import { describe, expect, it } from "vitest";
import { createBundleGraph } from "./code-splitting.js";
import { mulberry32 } from "../lib/rng.js";

describe("BundleGraph", () => {
  it("keeps lazy modules out of the initial set", () => {
    const g = createBundleGraph({
      entry: "home",
      modules: {
        app: { id: "app", bytes: 10 },
        home: { id: "home", bytes: 5 },
        other: { id: "other", bytes: 99 },
      },
      routes: { home: ["app", "home"], other: ["app", "other"] },
      lazy: ["other"],
    });
    expect(g.initialModuleIds()).not.toContain("other");
    expect(g.initialBytes()).toBe(15);
  });

  it("preload reduces wait when prefetch overlaps", () => {
    const make = () =>
      createBundleGraph({
        entry: "home",
        modules: {
          app: { id: "app", bytes: 0 },
          chunk: { id: "chunk", bytes: 100 },
        },
        routes: { home: ["app"], page: ["app", "chunk"] },
        lazy: ["chunk"],
      });
    const cold = make().navigate("page", { nowMs: 0, networkBytesPerMs: 10 });
    const g = make();
    g.preload("chunk", 0);
    const warm = g.navigate("page", { nowMs: 5, networkBytesPerMs: 10 });
    expect(warm.waitMs).toBeLessThan(cold.waitMs);
    expect(warm.waitMs).toBe(5); // 50 bytes left / 10 B/ms
  });
});

describe("property: bytes are downloaded once and preloads remove waiting", () => {
  it("for random graphs: initial bytes are the eager entry modules, a revisit downloads nothing, an early preload waits 0 ms", () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const ids = Array.from({ length: rng.int(3, 10) }, (_, i) => `m${i}`);
      const modules = Object.fromEntries(ids.map((id) => [id, { id, bytes: rng.int(1, 500) }]));
      const pick = () => ids.filter(() => rng.next() < 0.5);
      const routes = { home: pick(), a: pick(), b: pick() };
      const lazy = pick();
      const g = createBundleGraph({ entry: "home", modules, routes, lazy });
      const eager = routes.home.filter((id) => !lazy.includes(id));
      expect(g.initialBytes()).toBe(eager.reduce((s, id) => s + modules[id]!.bytes, 0));
      const routeBytes = routes.a.reduce((s, id) => s + modules[id]!.bytes, 0);
      for (const id of routes.b) g.preload(id, 0);
      const first = g.navigate("a", { nowMs: 0, networkBytesPerMs: 2 });
      expect(first.downloadedBytes + first.fromCacheBytes).toBe(routeBytes);
      expect(g.navigate("a", { nowMs: 10, networkBytesPerMs: 2 })).toEqual({ waitMs: 0, downloadedBytes: 0, fromCacheBytes: routeBytes });
      expect(g.navigate("b", { nowMs: 1_000, networkBytesPerMs: 2 }).waitMs).toBe(0);
    }
  });
});
