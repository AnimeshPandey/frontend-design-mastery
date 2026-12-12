import type { Rng } from "../../../lib/rng.js";

export const FRAME = 1000 / 60;
export const COST = { script: 0.001, style: 0.002, layout: 0.016, paint: 0.012, composite: 0.003 };

export type Technique =
  | "left/top in requestAnimationFrame"
  | "transform in requestAnimationFrame"
  | "transform as a CSS or Web Animations animation"
  | "FLIP: measure once, then a transform animation";

export function frameCost(technique: Technique, elements: number, frame: number) {
  const per = (ms: number) => ms * elements;
  switch (technique) {
    case "left/top in requestAnimationFrame":
      return { main: per(COST.script + COST.style + COST.layout + COST.paint + COST.composite), compositor: 0 };
    case "transform in requestAnimationFrame":
      return { main: per(COST.script + COST.style + COST.composite), compositor: 0 };
    case "transform as a CSS or Web Animations animation":
      return { main: 0, compositor: per(COST.composite) };
    case "FLIP: measure once, then a transform animation":
      return frame === 0 ? { main: per(COST.script + COST.style + COST.layout), compositor: 0 } : { main: 0, compositor: per(COST.composite) };
  }
}

export function animate(rng: Rng, technique: Technique, elements: number, frames: number, longTasks: [number, number][]) {
  let shown = 0;
  let nextFree = 0;
  let mainMs = 0;
  for (let k = 0; k < frames; k++) {
    const jitter = 0.8 + 0.4 * rng.next();
    const { main, compositor } = frameCost(technique, elements, k);
    if (main === 0) {
      if (compositor * jitter <= FRAME) shown++;
      continue;
    }
    if (k < nextFree) continue;
    const t = k * FRAME;
    const blocking = longTasks.find(([s, e]) => t >= s && t < e);
    if (blocking) {
      nextFree = Math.ceil(blocking[1] / FRAME);
      continue;
    }
    mainMs += main * jitter;
    nextFree = Math.max(k + 1, Math.ceil((t + main * jitter) / FRAME));
    if (nextFree <= frames) shown++;
  }
  return { dropped: frames - shown, mainMs };
}

export type Box = { left: number; top: number; width: number; height: number };

export function flip(first: Box, last: Box) {
  return { dx: first.left - last.left, dy: first.top - last.top, sx: first.width / last.width, sy: first.height / last.height };
}

export function applyTopLeft(box: Box, t: { dx: number; dy: number; sx: number; sy: number }): Box {
  return { left: box.left + t.dx, top: box.top + t.dy, width: box.width * t.sx, height: box.height * t.sy };
}

export function springEuler(dt: number, seconds: number, k = 170, c = 26) {
  let x = 0;
  let v = 0;
  let peak = 0;
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    const a = -k * (x - 1) - c * v;
    x += v * dt;
    v += a * dt;
    peak = Math.max(peak, Math.abs(x));
  }
  return { final: x, peak };
}

export function springSubstepped(dt: number, seconds: number, k = 170, c = 26, maxStep = 1 / 240) {
  let x = 0;
  let v = 0;
  let peak = 0;
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    const n = Math.ceil(dt / maxStep);
    for (let i = 0; i < n; i++) {
      v += (-k * (x - 1) - c * v) * (dt / n);
      x += v * (dt / n);
    }
    peak = Math.max(peak, Math.abs(x));
  }
  return { final: x, peak };
}
