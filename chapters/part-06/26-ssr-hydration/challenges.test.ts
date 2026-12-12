import { describe, expect, it } from "vitest";

describe("Challenge 1 — streaming SSR chunk order", () => {
  it("applies chunks in order and tracks early flush", async () => {
    // @ts-expect-error challenge
    const { createStreamingHydration } = await import("./ssr-hydration.js");
    const s = createStreamingHydration();
    s.pushChunk("<shell>");
    s.pushChunk("<body>");
    expect(s.flushed()).toBe("<shell><body>");
    expect(s.chunkCount()).toBe(2);
  });
});

describe("Challenge 2 — selective hydration priority", () => {
  it("hydrates high priority islands first", async () => {
    // @ts-expect-error challenge
    const { createSelectiveHydration } = await import("./ssr-hydration.js");
    const s = createSelectiveHydration();
    s.register("nav", { priority: 1 });
    s.register("ads", { priority: 9 });
    expect(s.next()).toBe("nav");
  });
});
