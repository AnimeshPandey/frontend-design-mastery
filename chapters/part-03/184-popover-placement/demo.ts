import { result, section, table } from "../../../lib/demo-format.js";
import { basePosition, clippingRect, overflow, place, toContainingBlock, type Rect, type Size } from "./popover-placement.js";

const viewport: Rect = { x: 0, y: 0, width: 400, height: 700 };
const menu: Size = { width: 240, height: 300 };
const spills = (r: Rect, area: Rect) => Object.values(overflow(r, area)).some((px) => px > 0);
const at = (x: number, y: number): Rect => ({ x, y, width: 80, height: 40 });

section("MODEL: rectangles in viewport coordinates, a 400 by 700 viewport and a 240 by 300 menu");

section("[1/4] One button, many places on the screen");
const anchors: Rect[] = [];
for (let y = 0; y <= viewport.height - 40; y += 20) for (let x = 0; x <= viewport.width - 80; x += 20) anchors.push(at(x, y));
const fixed = (a: Rect): Rect => ({ ...basePosition(a, menu, { gap: 8 }), ...menu });
const flippedOnly = (a: Rect): Rect => {
  const side = a.y + a.height + 8 + menu.height <= viewport.height ? "bottom" : "top";
  return { ...basePosition(a, menu, { gap: 8, side }), ...menu };
};
const full = (a: Rect) => place(a, menu, viewport, { gap: 8, padding: 8 });
table(["rule", "positions where the menu leaves the screen"], [
  ["always below, centred", anchors.filter((a) => spills(fixed(a), viewport)).length],
  ["flip above when below is short", anchors.filter((a) => spills(flippedOnly(a), viewport)).length],
  ["flip, size and shift", anchors.filter((a) => spills(full(a), viewport)).length],
]);
result([`${anchors.length} anchor positions tried`]);

section("[2/4] The room is smaller than the screen");
const panel: Rect = { x: 40, y: 100, width: 320, height: 360 };
const area = clippingRect(viewport, [panel]);
const button = at(260, 300);
const inViewport = place(button, menu, viewport, { gap: 8 });
const inPanel = place(button, menu, area, { gap: 8 });
table(["boundary", "side", "x", "y", "height", "cut off by the panel"], [
  ["the viewport", inViewport.side, inViewport.x, inViewport.y, inViewport.height, spills(inViewport, area) ? "yes" : "no"],
  ["the panel that clips", inPanel.side, inPanel.x, inPanel.y, inPanel.height, spills(inPanel, area) ? "yes" : "no"],
]);
result([`measured against the panel the menu scrolls inside ${inPanel.maxHeight} px`]);

section("[3/4] Updating on every scroll event");
// The reader's finger wobbles around the point where the menu stops fitting below.
const wobble = [340, 356, 344, 358, 346, 360, 342, 354];
const sides = (keep: boolean) => {
  let previous: "top" | "bottom" | "left" | "right" | undefined;
  return wobble.map((y) => {
    const placed = place(at(100, y), menu, viewport, { gap: 8, previous: keep ? previous : undefined });
    previous = placed.side;
    return placed.side;
  });
};
const changes = (list: string[]) => list.filter((side, i) => i > 0 && side !== list[i - 1]).length;
table(["anchor y", "forgets the side", "remembers it"], wobble.map((y, i) => [y, sides(false)[i]!, sides(true)[i]!]));
const tall: Size = { width: 240, height: 500 };
let fedBack: Size = tall;
for (const y of [330, 100]) fedBack = place(at(100, y), fedBack, viewport, { gap: 8 });
const fresh = place(at(100, 100), tall, viewport, { gap: 8 });
result([
  `side changes in ${wobble.length} updates: forgetting ${changes(sides(false))}, remembering ${changes(sides(true))}`,
  `feeding the capped size back leaves the menu ${fedBack.height} px tall where ${fresh.height} px is free`,
]);

section("[4/4] A transformed card around the popover");
const card = { x: 40, y: 100 };
const placed = place(at(100, 200), menu, viewport, { gap: 8 });
const written = toContainingBlock(placed, card);
const lands = (p: { x: number; y: number }) => `${p.x + card.x}, ${p.y + card.y}`;
table(["what is written to left and top", "where it lands", "wanted"], [
  ["viewport numbers", lands(placed), `${placed.x}, ${placed.y}`],
  ["numbers moved into the card", lands(written), `${placed.x}, ${placed.y}`],
]);
result(["position: fixed measures from the transformed card, not from the viewport"]);
