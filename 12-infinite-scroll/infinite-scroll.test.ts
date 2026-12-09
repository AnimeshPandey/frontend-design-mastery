import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../lib/clock.js";
import { createInfiniteScroll } from "./infinite-scroll.js";

describe("InfiniteScrollModel", () => {
  it("appends pages monotonically without duplicate pageKeys", async () => {
    const clock = fakeClock();
    let page = 0;
    const model = createInfiniteScroll(async () => {
      const key = `p${page}`;
      const cur = page;
      page++;
      await new Promise<void>((r) => clock.setTimeout(r, 10));
      return {
        pageKey: key,
        items: [cur],
        nextCursor: cur >= 2 ? null : String(cur + 1),
      };
    });

    for (let i = 0; i < 5; i++) {
      await settle(clock, model.loadMore(), 1000);
    }
    expect(model.pageKeys).toEqual(["p0", "p1", "p2"]);
    expect(model.items).toEqual([0, 1, 2]);
    expect(model.done).toBe(true);
  });

  it("loading lock drops overlapping loadMore while in flight", async () => {
    const clock = fakeClock();
    let fetches = 0;
    const model = createInfiniteScroll(async () => {
      fetches++;
      await new Promise<void>((r) => clock.setTimeout(r, 50));
      return { pageKey: "only", items: [1], nextCursor: null };
    });

    const burst = Promise.all([
      model.loadMore(),
      model.loadMore(),
      model.loadMore(),
    ]);
    const results = await settle(clock, burst, 5000);
    expect(fetches).toBe(1);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(model.pageKeys).toEqual(["only"]);
  });
});
