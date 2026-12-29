import { describe, expect, it } from "vitest";
import { basePosition, clippingRect, overflow, place, room, toContainingBlock, type Rect, type Side } from "./popover-placement.js";

const viewport: Rect = { x: 0, y: 0, width: 400, height: 700 };
const anchor = (x: number, y: number): Rect => ({ x, y, width: 80, height: 40 });
const menu = { width: 240, height: 300 };

describe("popover-placement", () => {
  it("aligns to the anchor, and mirrors start and end right to left", () => {
    const a = anchor(100, 100);
    expect(basePosition(a, menu, { align: "start" }).x).toBe(100);
    expect(basePosition(a, menu, { align: "start", rtl: true }).x).toBe(-60);
    expect(basePosition(a, menu, { align: "center", rtl: true }).x).toBe(20);
    expect(basePosition(a, menu, { side: "right", align: "start", rtl: true })).toEqual({ x: 180, y: 100 });
  });

  it("flips when the preferred side is short", () => {
    expect(place(anchor(100, 100), menu, viewport).side).toBe("bottom");
    expect(place(anchor(100, 600), menu, viewport).side).toBe("top");
  });

  it("takes the roomier side and caps the height when neither fits", () => {
    const placed = place(anchor(100, 400), { width: 240, height: 500 }, viewport, { gap: 8, padding: 8 });
    expect(placed).toMatchObject({ side: "top", maxHeight: 384, height: 384, y: 8 });
  });

  it("shifts inside the boundary and keeps the arrow on the anchor", () => {
    const placed = place(anchor(0, 100), menu, viewport, { padding: 8 });
    expect(placed.x).toBe(8);
    expect(placed.x + placed.arrow).toBe(40);
  });

  it("follows an anchor that has left the screen, and says to hide", () => {
    const placed = place(anchor(100, -200), menu, viewport);
    expect(placed.hidden).toBe(true);
    expect(placed.y).toBe(-160);
  });

  it("property: never leaves the boundary while the anchor is inside it", () => {
    let seed = 7;
    const random = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
    const sides: Side[] = ["top", "bottom", "left", "right"];
    for (let i = 0; i < 2000; i++) {
      const a = { x: random(360), y: random(660), width: 40, height: 40 };
      const size = { width: 1 + random(600), height: 1 + random(900) };
      const placed = place(a, size, viewport, { side: sides[random(4)]!, gap: random(16), padding: random(16) });
      // With no room at all on a side the popover has no size, so it can hide nothing.
      if (placed.width === 0 || placed.height === 0) continue;
      expect(Object.values(overflow(placed, viewport))).toEqual([0, 0, 0, 0]);
    }
  });

  it("keeps the last side while it still fits", () => {
    expect(place(anchor(100, 340), menu, viewport, { previous: "top" }).side).toBe("top");
    expect(place(anchor(100, 100), menu, viewport, { previous: "top" }).side).toBe("bottom");
  });

  it("does not flap when it fits on neither side", () => {
    const tall = { width: 240, height: 500 };
    let previous: Side | undefined;
    const sides = [320, 340, 320, 340, 320].map((y) => (previous = place(anchor(100, y), tall, viewport, { previous }).side));
    expect(new Set(sides).size).toBe(1);
    expect(place(anchor(100, 100), tall, viewport, { previous: "top" }).side).toBe("bottom");
  });

  it("intersects clipping ancestors and converts into a containing block", () => {
    expect(clippingRect(viewport, [{ x: 40, y: 100, width: 500, height: 100 }])).toEqual({ x: 40, y: 100, width: 360, height: 100 });
    expect(clippingRect(viewport, [{ x: 500, y: 0, width: 10, height: 10 }]).width).toBe(0);
    expect(room(anchor(0, 0), viewport, "top", 8, 8)).toBe(0);
    expect(toContainingBlock({ x: 100, y: 120 }, { x: 40, y: 100 })).toEqual({ x: 60, y: 20 });
    expect(toContainingBlock({ x: 1, y: 2 }, null)).toEqual({ x: 1, y: 2 });
  });
});
