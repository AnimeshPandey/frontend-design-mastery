import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { FRAME, animate, applyTopLeft, flip, frameCost, springEuler, springSubstepped, type Technique } from "./animation-pipeline.js";

describe("frames", () => {
  it("keeps transform animations off the main thread after the first frame", () => {
    expect(frameCost("transform as a CSS or Web Animations animation", 500, 5).main).toBe(0);
    expect(frameCost("FLIP: measure once, then a transform animation", 500, 0).main).toBeGreaterThan(0);
    expect(frameCost("FLIP: measure once, then a transform animation", 500, 1).main).toBe(0);
  });

  it("drops about half the frames when each frame's work is just over the budget", () => {
    const fps30 = animate(mulberry32(1), "left/top in requestAnimationFrame", Math.ceil((FRAME * 1.25) / 0.034), 120, []);
    expect(fps30.dropped).toBeGreaterThanOrEqual(55);
    expect(fps30.dropped).toBeLessThanOrEqual(65);
  });

  it("property: compositor animations never drop frames to long tasks, main-thread ones always do", () => {
    for (let seed = 0; seed < 50; seed++) {
      const r = mulberry32(seed);
      const start = r.int(0, 1_500);
      const tasks: [number, number][] = [[start, start + r.int(50, 300)]];
      const run = (t: Technique, n: number) => animate(mulberry32(seed), t, n, 120, tasks).dropped;
      expect(run("transform as a CSS or Web Animations animation", 500)).toBe(0);
      expect(run("transform in requestAnimationFrame", 10)).toBeGreaterThan(0);
      expect(run("left/top in requestAnimationFrame", 500)).toBeGreaterThanOrEqual(run("transform in requestAnimationFrame", 500));
    }
  });
});

describe("FLIP and springs", () => {
  it("inverts any layout change exactly with a top-left origin", () => {
    const first = { left: 10, top: 20, width: 100, height: 50 };
    const last = { left: 300, top: 5, width: 200, height: 25 };
    expect(applyTopLeft(last, flip(first, last))).toEqual(first);
  });

  it("substepping keeps a spring stable where explicit Euler diverges", () => {
    expect(springEuler(0.25, 2).peak).toBeGreaterThan(100);
    for (const dt of [1 / 60, 0.1, 0.25, 0.5]) {
      const s = springSubstepped(dt, 3);
      expect(s.peak).toBeLessThan(1.05);
      expect(Math.abs(s.final - 1)).toBeLessThan(1e-3);
    }
  });
});
