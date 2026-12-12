import { describe, expect, it } from "vitest";

describe("Challenge 1 — specificity calculator", () => {
  it("computes (ids, classes, types) per Selectors Level 4", async () => {
    // @ts-expect-error challenge
    const { specificity } = await import("./css-architecture-at-scale.js");
    const cases: Array<[string, [number, number, number]]> = [
      ["*", [0, 0, 0]],
      ["button", [0, 0, 1]],
      [".btn.btn-primary", [0, 2, 0]],
      ["#app main > .card", [1, 1, 1]],
      ["a[href^='http']:hover", [0, 2, 1]],
      ["p::first-line", [0, 0, 2]],
      ["li:nth-child(2n + 1)", [0, 1, 1]],
      [":where(#nav .item) a", [0, 0, 1]],
      [":is(#nav, .menu) a", [1, 0, 1]],
      [":not(.a, .b.c)", [0, 2, 0]],
      ["div:has(> img.hero)", [0, 1, 2]],
      ["ul li + li ~ li", [0, 0, 4]],
    ];
    for (const [sel, want] of cases) expect([sel, specificity(sel)]).toEqual([sel, want]);
  });
});

describe("Challenge 2 — unused CSS over a usage graph", () => {
  it("finds dead classes and the bytes each route ships but never uses", async () => {
    // @ts-expect-error challenge
    const { unusedCss } = await import("./css-architecture-at-scale.js");
    const graph = {
      routes: { "/": ["Home"], "/settings": ["Settings"] },
      components: {
        Home: { imports: ["Button", "Card"], uses: ["home"] },
        Settings: { imports: ["Button", "Form"], uses: ["settings", "card-title"] },
        Button: { imports: [], uses: ["btn", "btn-primary"] },
        Card: { imports: [], uses: ["card"] },
        Form: { imports: ["Button"], uses: ["form"] },
      },
      classes: {
        home: { bytes: 100, definedIn: "Home" },
        settings: { bytes: 100, definedIn: "Settings" },
        btn: { bytes: 300, definedIn: "Button" },
        "btn-primary": { bytes: 50, definedIn: "Button" },
        "btn-ghost": { bytes: 50, definedIn: "Button" },
        card: { bytes: 200, definedIn: "Card" },
        "card-title": { bytes: 80, definedIn: "Card" },
        form: { bytes: 120, definedIn: "Form" },
      },
    };
    expect(unusedCss(graph)).toEqual({ deadClasses: ["btn-ghost"], unusedBytes: { "/": 130, "/settings": 50 } });
  });
});
