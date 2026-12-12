import { describe, expect, it } from "vitest";
import { TOKEN_UPDATES, createTokenPerfModel, tokenUpdate } from "./design-tokens-perf.js";
import { mulberry32 } from "../../../lib/rng.js";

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

describe("tokenUpdate", () => {
  it("restyles the subtree under the variable and lays out the page unless contained", () => {
    expect(TOKEN_UPDATES.map((u) => tokenUpdate([500, 300], 1, u))).toEqual([
      { writes: 60, restyled: 60, laidOut: 0, ms: 0.18 },
      { writes: 1, restyled: 800, laidOut: 0, ms: 1.601 },
      { writes: 1, restyled: 300, laidOut: 0, ms: 0.601 },
      { writes: 1, restyled: 300, laidOut: 800, ms: 3.801 },
      { writes: 1, restyled: 300, laidOut: 300, ms: 1.801 },
    ]);
  });
});
