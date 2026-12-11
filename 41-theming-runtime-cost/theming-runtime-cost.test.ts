import { describe, expect, it } from "vitest";
import { createThemingModel } from "./theming-runtime-cost.js";
import { mulberry32 } from "../lib/rng.js";
import type { ThemeMode } from "./theming-runtime-cost.js";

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

describe("property: a blocking theme script never paints the wrong theme", () => {
  it("for every preference, system setting and default, the blocker shows 0 wrong frames and both boots apply the same theme", () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const pref = (["light", "dark", "system"] as ThemeMode[])[rng.int(0, 2)]!;
      const system = rng.next() < 0.5 ? "light" : "dark";
      const fallback = rng.next() < 0.5 ? "light" : "dark";
      const m = createThemingModel();
      m.setUserPref(pref);
      m.setSystem(system);
      const resolved = pref === "system" ? system : pref;
      const blocked = m.bootWithBlocker();
      const unblocked = m.bootWithoutBlocker(fallback);
      expect(blocked.foucFrames).toBe(0);
      expect(blocked.appliedTheme).toBe(resolved);
      expect(unblocked.appliedTheme).toBe(resolved);
      expect(unblocked.foucFrames === 0).toBe(fallback === resolved);
    }
  });
});
