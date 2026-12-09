import { result, section, table } from "../lib/demo-format.js";
import { createImageSlot } from "./images-and-cls.js";

const viewport = { width: 400, height: 800 };

const unsized = createImageSlot({ x: 0, y: 100, viewport });
const unsizedShift = unsized.load(800, 600).shift;

const reserved = createImageSlot({
  x: 0,
  y: 100,
  width: 400,
  height: 300,
  viewport,
});
const reservedShift = reserved.load(800, 600).shift;

section("SIMULATION: hero image load — unsized vs width/height reserved");
section("[1/3] Layout shift on load");
table(
  ["strategy", "reserved", "box after load", "CLS contrib"],
  [
    [
      "unsized",
      "0×0",
      `${unsized.box.width}×${unsized.box.height}`,
      unsizedShift.toFixed(4),
    ],
    [
      "reserved aspect",
      "400×300",
      `${reserved.box.width}×${reserved.box.height}`,
      reservedShift.toFixed(4),
    ],
  ],
);
section("[2/3] What changed");
section("  Unsized slot jumped from 0×0 to natural size and shoved content.");
section("  Reserved box already matched the final size — load painted pixels only.");
section("[3/3] What the numbers mean");
section("  CLS contribution is impact × distance; a reserved box scores 0.");
result([
  `unsized CLS ${unsizedShift.toFixed(4)}; reserved CLS ${reservedShift.toFixed(4)}.`,
  "Width/height reserved → CLS 0 on load; unsized heroes shift the page.",
]);
