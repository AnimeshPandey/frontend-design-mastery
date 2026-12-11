import { describe, expect, it } from "vitest";
import { createTokenPerfModel } from "./design-tokens-perf.js";
import { mulberry32 } from "../lib/rng.js";

describe("design tokens perf", () => {
  it("css vars layoutCount is 1 regardless of component count", () => {
    const m = createTokenPerfModel();
    const r = m.switchCssVars(500, { "--a": "1", "--b": "2" });
    expect(r.layoutCount).toBe(1);
  });

  it("inline styles scale layouts with components", () => {
    const m = createTokenPerfModel();
    const r = m.switchInline(500, { "--a": "1" });
    expect(r.layoutCount).toBe(500);
  });
});

describe("property: cost of a theme switch", () => {
  it("CSS variables cost 1 layout and one write per token; inline styles cost one layout per component and a write per token per component", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const next = Object.fromEntries(Array.from({ length: rng.int(0, 40) }, (_, i) => [`--t${i}`, `#${rng.int(0, 0xffffff).toString(16)}`]));
      const count = rng.int(1, 2_000);
      const m = createTokenPerfModel();
      const vars = m.switchCssVars(count, next);
      expect([vars.layoutCount, vars.styleWrites]).toEqual([1, Object.keys(next).length]);
      const inline = m.switchInline(count, next);
      expect([inline.layoutCount, inline.styleWrites]).toEqual([count, count * Object.keys(next).length]);
      expect(m.theme()).toEqual(next);
    }
  });
});
