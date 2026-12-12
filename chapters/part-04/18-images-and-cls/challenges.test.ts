/**
 * Challenges for chapter 18.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — srcset candidate picker", () => {
  it("picks the smallest candidate >= target densitx width", async () => {
    // @ts-expect-error challenge export
    const { pickSrcSet } = await import("./images-and-cls.js");
    const url = pickSrcSet({
      candidates: [
        { url: "a.jpg", width: 320 },
        { url: "b.jpg", width: 640 },
        { url: "c.jpg", width: 1280 },
      ],
      cssWidth: 300,
      dpr: 2,
    });
    expect(url).toBe("b.jpg");
  });
});

describe("Challenge 2 — LQIP blur-up without shift", () => {
  it("swap from placeholder to full keeps the same box", async () => {
    // @ts-expect-error challenge export
    const { createLqipSlot } = await import("./images-and-cls.js");
    const slot = createLqipSlot({
      width: 400,
      height: 300,
      viewport: { width: 400, height: 800 },
    });
    const a = slot.showPlaceholder();
    const b = slot.showFull(800, 600);
    expect(b.shift).toBe(0);
    expect(a.box).toEqual(b.box);
  });
});
