import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { animate, applyTopLeft, flip, springEuler, springSubstepped, type Box, type Technique } from "./animation-pipeline.js";

const ELEMENTS = 500;
const FRAMES = 120;
const LONG_TASKS: [number, number][] = [[500, 580], [1_300, 1_380]];

section(`MODEL: ${ELEMENTS} cards slide across the screen for ${FRAMES} frames at 60 Hz; two 80 ms long tasks hit the main thread`);
section("[1/3] Dropped frames by animation technique");
const techniques: Technique[] = [
  "left/top in requestAnimationFrame",
  "transform in requestAnimationFrame",
  "transform as a CSS or Web Animations animation",
  "FLIP: measure once, then a transform animation",
];
const runs = techniques.map((t) => ({ t, ...animate(mulberry32(78), t, ELEMENTS, FRAMES, LONG_TASKS) }));
table(["technique", `dropped frames (of ${FRAMES})`, "main-thread time"], runs.map((r) => [r.t, r.dropped, `${r.mainMs.toFixed(0)} ms`]));

section("[2/3] FLIP on 1000 random layout changes: invert the last box back onto the first");
const rng = mulberry32(780);
const box = (): Box => ({ left: rng.int(0, 1_200), top: rng.int(0, 800), width: rng.int(20, 400), height: rng.int(20, 300) });
let maxError = 0;
for (let i = 0; i < 1_000; i++) {
  const first = box();
  const last = box();
  const back = applyTopLeft(last, flip(first, last));
  maxError = Math.max(maxError, Math.abs(back.left - first.left), Math.abs(back.top - first.top), Math.abs(back.width - first.width), Math.abs(back.height - first.height));
}
table(["layout changes", "largest error after inverting (px)"], [[1_000, maxError.toFixed(6)]]);

section("[3/3] A spring (stiffness 170, damping 26) from 0 to 1 over 2 s, stepped by frame time");
const springs = [
  { name: "explicit Euler, 16.7 ms frames", r: springEuler(1 / 60, 2) },
  { name: "explicit Euler, 250 ms frames (throttled or blocked tab)", r: springEuler(0.25, 2) },
  { name: "semi-implicit Euler with 1/240 s substeps, 250 ms frames", r: springSubstepped(0.25, 2) },
];
const fmt = (n: number) => (Math.abs(n) >= 1_000 ? n.toExponential(2) : n.toFixed(3));
table(["integrator", "largest position", "position after 2 s"], springs.map((s) => [s.name, fmt(s.r.peak), fmt(s.r.final)]));

const [left, rafTransform, compositor, flipRun] = runs;
result([
  `dropped frames: ${left!.dropped} of ${FRAMES} animating left/top, ${rafTransform!.dropped} animating transform from requestAnimationFrame, ${compositor!.dropped} as a compositor animation, ${flipRun!.dropped} with FLIP; FLIP's largest inversion error is ${maxError.toFixed(6)} px over 1000 changes.`,
  `a spring stepped by explicit Euler peaks at ${fmt(springs[0]!.r.peak)} with 16.7 ms frames and ${fmt(springs[1]!.r.peak)} with 250 ms frames; substepped it peaks at ${fmt(springs[2]!.r.peak)} and ends at ${fmt(springs[2]!.r.final)}.`,
]);
