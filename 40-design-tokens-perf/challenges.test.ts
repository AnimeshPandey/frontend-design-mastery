import { describe, expect, it } from "vitest";

describe("Challenge 1 — token graph bundle size", () => {
  it("counts unique referenced tokens", async () => {
    // @ts-expect-error challenge
    const { tokenBundleSize } = await import("./design-tokens-perf.js");
    expect(
      tokenBundleSize({
        used: ["color.bg", "color.fg"],
        graph: { "color.bg": 10, "color.fg": 10, "color.unused": 99 },
      }),
    ).toBe(20);
  });
});

describe("Challenge 2 — SSR class theme", () => {
  it("applies theme class without inline writes", async () => {
    // @ts-expect-error challenge
    const { ssrThemeSwitch } = await import("./design-tokens-perf.js");
    const r = ssrThemeSwitch({ components: 100, theme: "dark" });
    expect(r.styleWrites).toBe(0);
    expect(r.classOnHtml).toBe("dark");
  });
});
