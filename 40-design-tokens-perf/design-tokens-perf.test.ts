import { describe, expect, it } from "vitest";
import { createTokenPerfModel } from "./design-tokens-perf.js";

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
