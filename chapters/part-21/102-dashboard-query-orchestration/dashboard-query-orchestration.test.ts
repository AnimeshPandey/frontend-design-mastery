import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ABOVE_FOLD, ARROW_ROW_BYTES, DASHBOARD, ENGINE_BYTES, ENGINE_INIT_MS, FILTERING, PLANS, crossFilters, decode, load, mergeExact } from "./dashboard-query-orchestration.js";

describe("dashboard query orchestration", () => {
  it("merges widgets that share a dataset, grouping and filters, never limited ones", () => {
    const qs = mergeExact(DASHBOARD);
    expect(qs).toHaveLength(17);
    expect(qs.find((q) => q.dataset === "orders" && q.groupBy.length === 0)).toMatchObject({ measures: ["sum:revenue", "count:orders"], widgets: ["revenue", "orders"] });
    expect(qs.filter((q) => q.widgets.includes("top-campaigns") || q.widgets.includes("top-products")).every((q) => q.widgets.length === 1)).toBe(true);
    expect(qs.find((q) => q.widgets.includes("emea-revenue-by-day"))!.widgets).toEqual(["emea-revenue-by-day"]);
  });

  it("loads visible widgets sooner when their queries go first", () => {
    const r = PLANS.map((p) => load(mulberry32(3), DASHBOARD, p));
    expect(r.map((x) => x.requests)).toEqual([24, 17, 17]);
    expect(r[2]!.visibleMs).toBeLessThan(r[1]!.visibleMs);
    expect(ABOVE_FOLD.size).toBe(8);
  });

  it("decodes Arrow with less time and memory than JSON rows", () => {
    expect(decode(1_000_000, "Arrow")).toEqual({ wire: 11_000_000, ms: 0.3 + 22, memory: 22_000_000 });
    expect(decode(1_000_000, "JSON").ms).toBeCloseTo(350);
  });

  it("pays for a local extract up front, then answers clicks without the server", () => {
    const qs = mergeExact(DASHBOARD);
    const server = crossFilters(mulberry32(4), qs, 10, FILTERING[0]);
    const local = crossFilters(mulberry32(4), qs, 10, FILTERING[1]);
    expect(server).toMatchObject({ upfrontBytes: 0, readyMs: 0, rowsShipped: 0 });
    expect(local.upfrontBytes).toBe((2_000_000 * ARROW_ROW_BYTES) / 2 + ENGINE_BYTES);
    expect(local.readyMs).toBeCloseTo(local.upfrontBytes / 2_500 + ENGINE_INIT_MS);
    expect(local.avgClickMs).toBeLessThan(server.avgClickMs);
  });

  it("property: merging keeps every widget exactly once with its measures, in queries of one shape", () => {
    for (let seed = 0; seed < 30; seed++) {
      const rng = mulberry32(seed);
      const ws = DASHBOARD.filter(() => rng.next() < 0.7).sort(() => rng.next() - 0.5);
      const qs = mergeExact(ws);
      expect(qs.flatMap((q) => q.widgets).sort()).toEqual(ws.map((x) => x.id).sort());
      for (const q of qs) {
        const members = ws.filter((x) => q.widgets.includes(x.id));
        expect(new Set(members.map((x) => `${x.dataset}|${[...x.groupBy].sort()}|${JSON.stringify(x.filters)}`)).size).toBe(1);
        for (const x of members) for (const m of x.measures) expect(q.measures).toContain(m);
        if (members.some((x) => x.limit)) expect(members).toHaveLength(1);
      }
    }
  });
});
