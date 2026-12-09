import { describe, expect, it } from "vitest";

describe("Challenge 1 — paint containment theme islands", () => {
  it("limits repaint to contained root", async () => {
    // @ts-expect-error challenge
    const { themeRepaint } = await import("./theming-runtime-cost.js");
    const r = themeRepaint({ contain: true, nodes: 1000 });
    expect(r.painted).toBeLessThan(1000);
  });
});

describe("Challenge 2 — system vs user pref precedence", () => {
  it("user pref wins over system", async () => {
    // @ts-expect-error challenge
    const { resolveTheme } = await import("./theming-runtime-cost.js");
    expect(resolveTheme({ user: "light", system: "dark" })).toBe("light");
  });
});
