/**
 * Challenges for chapter 17.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — shared chunk attribution", () => {
  it("attributes shared module bytes once across routes", async () => {
    // @ts-expect-error challenge export
    const { createBundleGraphWithShared } = await import("./code-splitting.js");
    const g = createBundleGraphWithShared({
      entry: "home",
      modules: {
        app: { id: "app", bytes: 10 },
        shared: { id: "shared", bytes: 40 },
        a: { id: "a", bytes: 5 },
        b: { id: "b", bytes: 5 },
      },
      routes: {
        home: ["app"],
        a: ["app", "shared", "a"],
        b: ["app", "shared", "b"],
      },
      lazy: ["shared", "a", "b"],
    });
    g.navigate("a", { nowMs: 0, networkBytesPerMs: 1000 });
    const second = g.navigate("b", { nowMs: 0, networkBytesPerMs: 1000 });
    expect(second.downloadedBytes).toBe(5); // only b; shared already cached
    expect([g.attributedTo("shared"), g.attributedTo("b")]).toEqual(["a", "b"]);
  });
});

describe("Challenge 2 — import-on-visible", () => {
  it("starts download when the sentinel becomes visible", async () => {
    // @ts-expect-error challenge export
    const { createVisibleImport } = await import("./code-splitting.js");
    const v = createVisibleImport({ moduleId: "widget", bytes: 50 });
    expect(v.started).toBe(false);
    v.onVisible(10);
    expect(v.started).toBe(true);
    expect(v.startedAtMs).toBe(10);
  });
});
