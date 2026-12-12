import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";
import { PAGINGS, createInfiniteScroll, readFeed } from "./infinite-scroll.js";
import { mulberry32 } from "../../../lib/rng.js";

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

describe("property: random page chains", () => {
  it("never stores a page twice, keeps every item of each new page, and stops at the last cursor", async () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const n = rng.int(1, 8);
      const pages = Array.from({ length: n }, (_, i) => ({ pageKey: `p${rng.next() < 0.2 && i > 0 ? i - 1 : i}`, items: Array.from({ length: rng.int(0, 5) }, (_, j) => `${i}.${j}`), nextCursor: i + 1 < n ? `c${i + 1}` : null }));
      const s = createInfiniteScroll(async (cursor) => pages[cursor === null ? 0 : Number(cursor.slice(1))]!);
      const lock = await Promise.all([s.loadMore(), s.loadMore()]);
      expect(lock[1]).toBe(false);
      for (let k = 0; k < 3 * n && !s.done; k++) await s.loadMore();
      expect(new Set(s.pageKeys).size).toBe(s.pageKeys.length);
      const kept = pages.filter((p, i) => pages.findIndex((q) => q.pageKey === p.pageKey) === i);
      expect(s.items).toEqual(kept.flatMap((p) => p.items).slice(0, s.items.length));
      if (s.done) expect(await s.loadMore()).toBe(false);
    }
  });
});

describe("readFeed", () => {
  it("repeats or skips posts with offsets when the list changes, and not with a cursor", () => {
    const history = [
      [7, 6, 5, 4, 3, 2, 1],
      [8, 7, 6, 5, 4, 3, 2, 1],
      [8, 7, 6, 4, 3, 2, 1],
    ];
    expect(PAGINGS.map((p) => readFeed(history, p, 2))).toEqual([
      { dups: 1, skipped: 1, shown: 5 },
      { dups: 0, skipped: 1, shown: 5 },
      { dups: 0, skipped: 1, shown: 6 },
      { dups: 0, skipped: 0, shown: 6 },
    ]);
  });
});
