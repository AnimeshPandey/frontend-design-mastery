import { describe, expect, it } from "vitest";
import { CSS_PLANS, firstPaint, simulateCrp, type Resource } from "./critical-rendering-path.js";

describe("simulateCrp", () => {
  it("delays FCP until blocking CSS finishes", () => {
    const t = simulateCrp([
      { url: "/", type: "html", startMs: 0, durationMs: 50 },
      { url: "/a.css", type: "css", startMs: 0, durationMs: 300 },
    ]);
    expect(t.fcpMs).toBe(300);
    expect(t.fcpMs).toBeGreaterThan(t.parseEndMs);
  });

  it("FCP is never earlier than the last blocking CSS end (property)", () => {
    const cases: Resource[][] = [
      [
        { url: "/", type: "html", startMs: 0, durationMs: 40 },
        { url: "/a.css", type: "css", startMs: 5, durationMs: 100 },
        { url: "/b.css", type: "css", startMs: 10, durationMs: 250 },
      ],
      [
        { url: "/", type: "html", startMs: 0, durationMs: 200 },
        { url: "/a.css", type: "css", startMs: 0, durationMs: 50 },
      ],
      [{ url: "/", type: "html", startMs: 0, durationMs: 80 }],
    ];
    for (const resources of cases) {
      const t = simulateCrp(resources);
      const cssEnds = resources.filter((r) => r.type === "css").map((r) => r.startMs + r.durationMs);
      const lastCss = cssEnds.length ? Math.max(...cssEnds) : 0;
      expect(t.fcpMs).toBeGreaterThanOrEqual(Math.max(t.parseEndMs, lastCss));
    }
  });

  it("async script does not extend parse end beyond HTML duration", () => {
    const t = simulateCrp([
      { url: "/", type: "html", startMs: 0, durationMs: 100 },
      { url: "/a.js", type: "js", startMs: 0, durationMs: 500, scriptMode: "async" },
    ]);
    expect(t.parseEndMs).toBe(100);
    expect(t.fcpMs).toBe(100);
  });
});

describe("firstPaint", () => {
  it("waits for the slowest blocking resource: stylesheet, HTML or a third-party script on a new origin", () => {
    const net = { name: "test", rttMs: 100, kbPerMs: 1 };
    expect(CSS_PLANS.map((p) => firstPaint(p, net))).toEqual([680, 540, 444, 1040]);
  });
});
