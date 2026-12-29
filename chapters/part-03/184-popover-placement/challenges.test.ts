import { describe, expect, it } from "vitest";

const viewport = { x: 0, y: 0, width: 400, height: 700 };

describe("Challenge 1: pick the side with no preference", () => {
  it("takes the side that shows the most of the popover, in a fixed order on a tie", async () => {
    // @ts-expect-error challenge
    const { autoSide } = await import("./popover-placement.js");
    const size = { width: 240, height: 300 };
    // Both fit below and above: below wins the tie.
    expect(autoSide({ x: 160, y: 330, width: 80, height: 40 }, size, viewport)).toBe("bottom");
    expect(autoSide({ x: 160, y: 600, width: 80, height: 40 }, size, viewport)).toBe("top");
    // A short wide screen: neither below nor above has height, the right has both.
    const short = { x: 0, y: 0, width: 800, height: 320 };
    expect(autoSide({ x: 20, y: 140, width: 80, height: 40 }, size, short)).toBe("right");
    expect(autoSide({ x: 700, y: 140, width: 80, height: 40 }, size, short)).toBe("left");
    // The gap and the padding come out of the room.
    expect(autoSide({ x: 160, y: 325, width: 80, height: 40 }, size, viewport, { gap: 20, padding: 20 })).toBe("bottom");
  });
});

describe("Challenge 2: grow from the arrow", () => {
  it("returns the CSS transform-origin on the edge that faces the anchor", async () => {
    // @ts-expect-error challenge
    const { transformOrigin } = await import("./popover-placement.js");
    const placed = { x: 0, y: 0, width: 240, height: 300, arrow: 60, hidden: false };
    expect(transformOrigin({ ...placed, side: "bottom" })).toBe("60px 0px");
    expect(transformOrigin({ ...placed, side: "top" })).toBe("60px 300px");
    expect(transformOrigin({ ...placed, side: "right" })).toBe("0px 60px");
    expect(transformOrigin({ ...placed, side: "left" })).toBe("240px 60px");
  });
});
