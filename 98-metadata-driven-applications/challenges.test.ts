import { describe, expect, it } from "vitest";

describe("Challenge 1 — compile admin rules into an evaluation order", () => {
  const rules = [
    { id: "r-total", target: "total", reads: ["subtotal", "tax"] },
    { id: "r-subtotal", target: "subtotal", reads: ["qty", "price"] },
    { id: "r-tax", target: "tax", reads: ["subtotal", "region"] },
    { id: "r-discount-visible", target: "discount.visible", reads: ["plan"] },
    { id: "r-approval", target: "approval.required", reads: ["total", "discount"] },
  ];

  it("orders rules after the rules they read from, taking the earliest ready rule first", async () => {
    // @ts-expect-error challenge
    const { compileRules } = await import("./metadata-driven-applications.js");
    const compiled = compileRules(rules);
    expect(compiled.ok).toBe(true);
    expect(compiled.order).toEqual(["r-subtotal", "r-tax", "r-total", "r-discount-visible", "r-approval"]);
  });

  it("lists every rule a change reaches, directly or through computed values, in evaluation order", async () => {
    // @ts-expect-error challenge
    const { compileRules } = await import("./metadata-driven-applications.js");
    expect(compileRules(rules).dependents).toEqual({
      qty: ["r-subtotal", "r-tax", "r-total", "r-approval"],
      price: ["r-subtotal", "r-tax", "r-total", "r-approval"],
      subtotal: ["r-tax", "r-total", "r-approval"],
      tax: ["r-total", "r-approval"],
      region: ["r-tax", "r-total", "r-approval"],
      plan: ["r-discount-visible"],
      total: ["r-approval"],
      discount: ["r-approval"],
    });
  });

  it("refuses a cycle and names it", async () => {
    // @ts-expect-error challenge
    const { compileRules } = await import("./metadata-driven-applications.js");
    const looped = [
      { id: "x", target: "b", reads: ["a"] },
      { id: "w", target: "d", reads: ["q"] },
      { id: "y", target: "c", reads: ["b", "q"] },
      { id: "z", target: "a", reads: ["c"] },
    ];
    const r = compileRules(looped);
    expect(r.ok).toBe(false);
    expect(r.cycle).toHaveLength(4);
    expect(r.cycle[0]).toBe(r.cycle.at(-1));
    for (let i = 1; i < r.cycle.length; i++) expect(looped.some((x) => x.reads.includes(r.cycle[i - 1]) && x.target === r.cycle[i])).toBe(true);
    expect(compileRules([{ id: "s", target: "n", reads: ["n"] }])).toEqual({ ok: false, cycle: ["n", "n"] });
  });
});

describe("Challenge 2 — resolve a page layout for a record type, a profile and a client", () => {
  const layouts = [
    { id: "default", fields: [{ name: "name", widget: "text" }] },
    { id: "sales", profile: "sales", fields: [{ name: "name", widget: "text" }] },
    {
      id: "deal",
      recordType: "deal",
      fields: [
        { name: "name", widget: "text" },
        { name: "amount", widget: "multi-currency", fallbacks: ["currency", "number"] },
        { name: "score", widget: "rating", fallbacks: ["number"] },
        { name: "site", widget: "geo" },
      ],
    },
    { id: "deal-sales", recordType: "deal", profile: "sales", fields: [] },
    { id: "deal-copy", recordType: "deal", fields: [] },
  ];

  it("picks the most specific matching layout, the first one on a tie", async () => {
    // @ts-expect-error challenge
    const { resolveLayout } = await import("./metadata-driven-applications.js");
    const id = (t: string, p: string, ls = layouts) => resolveLayout(ls, t, p, ["text"])?.id ?? null;
    expect([id("deal", "sales"), id("deal", "support"), id("lead", "sales"), id("lead", "support"), id("lead", "support", layouts.slice(1))]).toEqual(["deal-sales", "deal", "sales", "default", null]);
  });

  it("falls back to the first widget the client supports, read-only, and reports what it cannot show", async () => {
    // @ts-expect-error challenge
    const { resolveLayout } = await import("./metadata-driven-applications.js");
    expect(resolveLayout(layouts, "deal", "support", ["text", "number", "currency"])).toEqual({
      id: "deal",
      fields: [
        { name: "name", widget: "text", readOnly: false },
        { name: "amount", widget: "currency", readOnly: true },
        { name: "score", widget: "number", readOnly: true },
      ],
      hidden: ["site"],
    });
    expect(resolveLayout(layouts, "deal", "support", ["text", "number"]).fields[1]).toEqual({ name: "amount", widget: "number", readOnly: true });
  });
});
