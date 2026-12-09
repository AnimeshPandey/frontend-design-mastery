import { describe, expect, it } from "vitest";
import { createThemingModel } from "./theming-runtime-cost.js";

describe("theming runtime cost", () => {
  it("FOUC without blocker when default ≠ resolved", () => {
    const m = createThemingModel();
    m.setSystem("dark");
    m.setUserPref("system");
    expect(m.bootWithoutBlocker("light").foucFrames).toBeGreaterThan(0);
  });

  it("blocker yields 0 FOUC frames", () => {
    const m = createThemingModel();
    m.setSystem("dark");
    expect(m.bootWithBlocker().foucFrames).toBe(0);
  });

  it("contrast audit flags identical fg/bg", () => {
    const m = createThemingModel();
    expect(m.auditContrast([{ fg: "#000", bg: "#000" }])).toBe(1);
  });
});
