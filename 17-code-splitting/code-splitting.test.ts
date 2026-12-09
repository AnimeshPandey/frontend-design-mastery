import { describe, expect, it } from "vitest";
import { createBundleGraph } from "./code-splitting.js";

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
