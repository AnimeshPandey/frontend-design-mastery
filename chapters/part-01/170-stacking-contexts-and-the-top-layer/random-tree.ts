import { mulberry32 } from "../../../lib/rng.js";
import type { Box } from "./stacking-contexts-and-the-top-layer.js";

/** A random tree of boxes named b0, b1 and so on, with a mix of the properties the model knows. */
export function randomTree(seed: number): Box {
  const rng = mulberry32(seed);
  let made = 0;
  const pick = <T>(list: readonly T[]) => list[rng.int(0, list.length - 1)]!;
  const make = (depth: number): Box => {
    const box: Box = { name: `b${made++}` };
    box.position = pick(["static", "static", "relative", "relative", "absolute", "fixed", "sticky"] as const);
    if (rng.next() < 0.5) box.zIndex = pick([-2, -1, 0, 1, 2]);
    if (rng.next() < 0.1) box.opacity = 0.9;
    if (rng.next() < 0.1) box.transform = true;
    if (rng.next() < 0.1) box.isolate = true;
    if (depth < 3) box.children = Array.from({ length: rng.int(0, 3) }, () => make(depth + 1));
    return box;
  };
  return { name: "root", children: [make(1), make(1), make(1)] };
}
