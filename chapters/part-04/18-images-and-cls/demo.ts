import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { FIXES, clsRun, createImageSlot, pageView } from "./images-and-cls.js";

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
section("[3/3] 500 views of a feed page: hero, consent banner, ad, 6 feed images, a font swap and Load more");
const rng = mulberry32(18);
const views = Array.from({ length: 500 }, () => pageView(rng));
const fixes = FIXES.map((f) => ({ how: f.how, ...clsRun(views, f) }));
table(
  ["fixes", "CLS p75", "sum of every shift p75", "views over 0.1 %"],
  fixes.map((r) => [r.how, String(r.clsP75), String(r.naiveP75), String(r.overPct)]),
);
result([
  `unsized CLS ${unsizedShift.toFixed(4)}; reserved CLS ${reservedShift.toFixed(4)}.`,
  "Width/height reserved → CLS 0 on load; unsized heroes shift the page.",
  `500 views: CLS p75 ${fixes[0]!.clsP75} with nothing reserved (${fixes[0]!.overPct}% over 0.1); sizing images ${fixes[1]!.clsP75}; reserving the ad slot ${fixes[2]!.clsP75}; an overlay banner ${fixes[3]!.clsP75} (${fixes[3]!.overPct}% over 0.1).`,
]);
