import { describe, expect, it } from "vitest";
import { DASHBOARD, mergeExact } from "./dashboard-query-orchestration.js";

const range = { range: "last-30-days" };
const ws = [
  { id: "revenue", dataset: "orders", groupBy: [], measures: ["sum:revenue"], filters: range },
  { id: "aov", dataset: "orders", groupBy: [], measures: ["avg:order_value"], filters: range },
  { id: "revenue-by-day", dataset: "orders", groupBy: ["day"], measures: ["sum:revenue"], filters: range },
  { id: "orders-by-day-channel", dataset: "orders", groupBy: ["day", "channel"], measures: ["count:orders"], filters: range },
  { id: "orders-by-channel", dataset: "orders", groupBy: ["channel"], measures: ["count:orders"], filters: range },
  { id: "users-by-day", dataset: "sessions", groupBy: ["day"], measures: ["distinct:users"], filters: range },
  { id: "users", dataset: "sessions", groupBy: [], measures: ["distinct:users"], filters: range },
  { id: "top-products", dataset: "orders", groupBy: ["product"], measures: ["sum:revenue"], filters: range, limit: 10 },
  { id: "emea-revenue", dataset: "orders", groupBy: [], measures: ["sum:revenue"], filters: { ...range, region: "EMEA" } },
];

describe("Challenge 1 — plan the dashboard's queries with roll-ups", () => {
  it("serves coarser widgets from a finer query when every measure adds up", async () => {
    // @ts-expect-error challenge
    const { planQueries } = await import("./dashboard-query-orchestration.js");
    const qs = planQueries(ws);
    expect(qs.map((q: { widgets: string[] }) => q.widgets)).toEqual([["revenue", "revenue-by-day", "orders-by-day-channel", "orders-by-channel"], ["aov"], ["users-by-day"], ["users"], ["top-products"], ["emea-revenue"]]);
    expect(qs[0]).toEqual({ dataset: "orders", groupBy: ["day", "channel"], filters: range, measures: ["count:orders", "sum:revenue"], widgets: ["revenue", "revenue-by-day", "orders-by-day-channel", "orders-by-channel"] });
  });

  it("plans fewer queries than exact merging for the whole dashboard, and keeps every widget answerable", async () => {
    // @ts-expect-error challenge
    const { planQueries } = await import("./dashboard-query-orchestration.js");
    const qs = planQueries(DASHBOARD);
    expect(qs).toHaveLength(11);
    expect(mergeExact(DASHBOARD)).toHaveLength(17);
    for (const x of DASHBOARD) {
      const q = qs.find((q: { widgets: string[] }) => q.widgets.includes(x.id));
      expect(x.groupBy.every((g) => q.groupBy.includes(g))).toBe(true);
      for (const m of x.measures) expect(q.measures).toContain(m);
      if (x.groupBy.length !== q.groupBy.length) expect(x.measures.every((m) => /^(sum|count):/.test(m))).toBe(true);
    }
  });
});

const dash = [
  { id: "spend-by-channel", dims: ["channel", "region"] },
  { id: "revenue-by-day", dims: ["day", "channel", "region"] },
  { id: "revenue-by-region", dims: ["region", "channel"] },
  { id: "top-products", dims: ["product"] },
];

describe("Challenge 2 — cross-filter state", () => {
  it("filters every other widget that has the dimension, never the widget clicked", async () => {
    // @ts-expect-error challenge
    const { crossFilter } = await import("./dashboard-query-orchestration.js");
    const a = crossFilter(dash, [], { type: "click", widget: "spend-by-channel", dimension: "channel", value: "Search", additive: false });
    expect(a).toEqual({ state: [{ widget: "spend-by-channel", dimension: "channel", values: ["Search"] }], refresh: ["revenue-by-day", "revenue-by-region"] });
    const b = crossFilter(dash, a.state, { type: "click", widget: "spend-by-channel", dimension: "channel", value: "Email", additive: true });
    expect(b.state[0].values).toEqual(["Email", "Search"]);
    const c = crossFilter(dash, b.state, { type: "click", widget: "revenue-by-region", dimension: "region", value: "EMEA", additive: false });
    expect(c.refresh).toEqual(["spend-by-channel", "revenue-by-day"]);
    expect(c.state.map((s: { widget: string }) => s.widget)).toEqual(["spend-by-channel", "revenue-by-region"]);
    const d = crossFilter(dash, c.state, { type: "click", widget: "spend-by-channel", dimension: "channel", value: "Search", additive: false });
    expect(d.state[0].values).toEqual(["Search"]);
    expect(d.refresh).toEqual(["revenue-by-day", "revenue-by-region"]);
  });

  it("toggles a lone selection off, clears one widget or all, and never mutates the old state", async () => {
    // @ts-expect-error challenge
    const { crossFilter } = await import("./dashboard-query-orchestration.js");
    const state = Object.freeze([Object.freeze({ widget: "spend-by-channel", dimension: "channel", values: Object.freeze(["Search"]) }), Object.freeze({ widget: "revenue-by-region", dimension: "region", values: Object.freeze(["EMEA"]) })]);
    expect(crossFilter(dash, state, { type: "click", widget: "revenue-by-region", dimension: "region", value: "EMEA", additive: false })).toEqual({ state: [state[0]], refresh: ["spend-by-channel", "revenue-by-day"] });
    expect(crossFilter(dash, state, { type: "click", widget: "spend-by-channel", dimension: "channel", value: "Search", additive: true }).state).toEqual([state[1]]);
    expect(crossFilter(dash, state, { type: "clear", widget: "spend-by-channel" }).refresh).toEqual(["revenue-by-day", "revenue-by-region"]);
    expect(crossFilter(dash, state, { type: "clear" })).toEqual({ state: [], refresh: ["spend-by-channel", "revenue-by-day", "revenue-by-region"] });
    expect(crossFilter(dash, [], { type: "clear" })).toEqual({ state: [], refresh: [] });
  });
});
