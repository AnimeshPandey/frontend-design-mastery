/**
 * Challenges for chapter 20.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — element timing attribution", () => {
  it("attributes LCP to a named element timing entry", async () => {
    // @ts-expect-error challenge export
    const { attributeLcp } = await import("./web-vitals.js");
    const r = attributeLcp({
      events: [
        { type: "paint", atMs: 100, elementId: "hero", size: 50 },
        { type: "element-timing", atMs: 120, elementId: "hero", name: "hero-lcp" },
      ],
    });
    expect(r.name).toBe("hero-lcp");
    expect(r.elementId).toBe("hero");
  });
});

describe("Challenge 2 — interaction exclusion rules", () => {
  it("ignores interactions marked as excluded", async () => {
    // @ts-expect-error challenge export
    const { interactionToNextPaintFiltered } = await import("./web-vitals.js");
    const v = interactionToNextPaintFiltered({
      events: [
        { type: "interaction", atMs: 10, durationMs: 500, exclude: true },
        { type: "interaction", atMs: 20, durationMs: 40, exclude: false },
      ],
    });
    expect(v).toBe(40);
  });
});
