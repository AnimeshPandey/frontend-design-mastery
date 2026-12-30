import type { PointerSample } from "./swipe-without-fighting-scroll.js";

/** A straight drag from (20, 400) through each leg, sampled every 16 ms, then released or cancelled. */
export function gesture(legs: { dx: number; dy: number; ms: number }[], end: "up" | "cancel" = "up", hold = 0): PointerSample[] {
  let x = 20;
  let y = 400;
  let t = 0;
  const samples: PointerSample[] = [{ type: "down", id: 1, x, y, t }];
  for (const leg of legs) {
    const steps = Math.max(1, Math.round(leg.ms / 16));
    for (let i = 1; i <= steps; i++) {
      samples.push({ type: "move", id: 1, x: x + (leg.dx * i) / steps, y: y + (leg.dy * i) / steps, t: t + (leg.ms * i) / steps });
    }
    x += leg.dx;
    y += leg.dy;
    t += leg.ms;
  }
  samples.push({ type: end, id: 1, x, y, t: t + hold + 8 });
  return samples;
}

export const GESTURES: { name: string; meant: boolean; samples: PointerSample[] }[] = [
  { name: "long slow swipe", meant: true, samples: gesture([{ dx: 160, dy: 4, ms: 600 }]) },
  { name: "short quick flick", meant: true, samples: gesture([{ dx: 70, dy: -3, ms: 80 }]) },
  { name: "scroll with a thumb's arc", meant: false, samples: gesture([{ dx: 8, dy: -40, ms: 48 }, { dx: 140, dy: -220, ms: 300 }]) },
  { name: "swipe, then back", meant: false, samples: gesture([{ dx: 150, dy: 0, ms: 300 }, { dx: -120, dy: 0, ms: 150 }]) },
  { name: "flick, then hold still", meant: false, samples: gesture([{ dx: 60, dy: 0, ms: 80 }], "up", 400) },
  { name: "browser takes over", meant: false, samples: gesture([{ dx: 150, dy: 0, ms: 200 }], "cancel") },
  { name: "tap with a wobble", meant: false, samples: gesture([{ dx: 6, dy: 3, ms: 90 }]) },
];
