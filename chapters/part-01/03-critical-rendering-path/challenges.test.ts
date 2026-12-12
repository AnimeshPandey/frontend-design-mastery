/**
 * Challenges for chapter 03.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — preload discovery", () => {
  it("starts a preloaded CSS earlier than document-order discovery", async () => {
    // @ts-expect-error challenge export
    const { simulateCrpWithPreload } = await import("./critical-rendering-path.js");
    const t = simulateCrpWithPreload(
      [
        { url: "/", type: "html", startMs: 0, durationMs: 100 },
        { url: "/late.css", type: "css", startMs: 80, durationMs: 100 },
      ],
      [{ url: "/late.css", as: "style", startMs: 0 }],
    );
    expect(t.fcpMs).toBeLessThan(180);
  });
});

describe("Challenge 2 — font-blocking phases", () => {
  it("reports optional vs block font paint times", async () => {
    // @ts-expect-error challenge export
    const { simulateFontBlocking } = await import("./critical-rendering-path.js");
    const r = simulateFontBlocking({ blockMs: 3000, swapMs: 100, fontReadyMs: 500 });
    expect(r.invisibleTextMs).toBeGreaterThan(0);
    expect(r.swapPaintMs).toBeLessThan(r.blockPaintMs);
  });
});
