/**
 * Challenges for chapter 12.
 */
import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";

describe("Challenge 1 — bidirectional infinite", () => {
  it("loads older and newer pages without dup keys", async () => {
    const clock = fakeClock();
    // @ts-expect-error challenge export
    const { createBidirectionalScroll } = await import("./infinite-scroll.js");
    const model = createBidirectionalScroll(async (dir: "up" | "down", cursor: string | null) => {
      await new Promise<void>((r) => clock.setTimeout(r, 10));
      if (dir === "down") {
        return { pageKey: `d-${cursor ?? "0"}`, items: [1], nextCursor: null };
      }
      return { pageKey: `u-${cursor ?? "0"}`, items: [0], nextCursor: null };
    });
    await settle(clock, model.loadDown(), 1000);
    await settle(clock, model.loadUp(), 1000);
    expect(model.pageKeys).toContain("d-0");
    expect(model.pageKeys).toContain("u-0");
    expect(new Set(model.pageKeys).size).toBe(model.pageKeys.length);
  });
});

describe("Challenge 2 — cache window eviction", () => {
  it("evicts pages outside a maxPages window", async () => {
    const clock = fakeClock();
    // @ts-expect-error challenge export
    const { createWindowedScroll } = await import("./infinite-scroll.js");
    let n = 0;
    const model = createWindowedScroll(
      async () => {
        const key = `p${n++}`;
        await new Promise<void>((r) => clock.setTimeout(r, 5));
        return { pageKey: key, items: [key], nextCursor: String(n) };
      },
      { maxPages: 2 },
    );
    for (let i = 0; i < 4; i++) {
      await settle(clock, model.loadMore(), 1000);
    }
    expect(model.pageKeys.length).toBeLessThanOrEqual(2);
    expect(model.pageKeys).not.toContain("p0");
  });
});
