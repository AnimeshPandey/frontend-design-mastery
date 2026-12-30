export type PointerSample = {
  type: "down" | "move" | "up" | "cancel";
  id: number;
  x: number;
  y: number;
  /** milliseconds */
  t: number;
};

export type Options = {
  /** movement in px below which the finger has not yet said anything */
  slop: number;
  /** share of the row's width that commits a slow swipe */
  distance: number;
  /** px per ms, measured just before release, that commits a short flick */
  velocity: number;
  /** how far back, in ms, the release velocity looks */
  window: number;
  width: number;
};

export const DEFAULTS: Options = { slop: 10, distance: 0.4, velocity: 0.5, window: 100, width: 320 };

export type Swipe =
  | { phase: "idle" }
  | { phase: "pending"; id: number; x0: number; y0: number }
  | { phase: "swiping"; id: number; x0: number; dx: number; trail: { x: number; t: number }[] }
  | { phase: "ignored"; id: number };

export type Step = { state: Swipe; outcome: "commit" | "revert" | null };

const idle: Swipe = { phase: "idle" };
const stay = (state: Swipe): Step => ({ state, outcome: null });

/** Which way the finger is going, once it has moved far enough to tell. */
export function axisOf(dx: number, dy: number, slop: number): "x" | "y" | null {
  if (Math.hypot(dx, dy) < slop) return null;
  return Math.abs(dx) > Math.abs(dy) ? "x" : "y";
}

/** Speed over the last `window` ms before `now`, so a finger that stopped has none. */
export function releaseVelocity(trail: { x: number; t: number }[], now: number, window: number): number {
  const end = trail.at(-1);
  if (!end) return 0;
  const from = trail.find((p) => now - p.t <= window);
  if (!from || now === from.t) return 0;
  return (end.x - from.x) / (now - from.t);
}

/** One pointer event in, the new state and any decision out. Nothing happens on the down event. */
export function step(state: Swipe, event: PointerSample, options: Options = DEFAULTS): Step {
  if (event.type === "down") {
    // A second finger does not take over a gesture that is already running.
    return state.phase === "idle" ? stay({ phase: "pending", id: event.id, x0: event.x, y0: event.y }) : stay(state);
  }
  if (state.phase === "idle" || event.id !== state.id) return stay(state);

  // The browser took the pointer, usually to scroll. Undo, never commit.
  if (event.type === "cancel") return { state: idle, outcome: state.phase === "swiping" ? "revert" : null };

  if (state.phase === "pending") {
    if (event.type === "up") return stay(idle);
    const dx = event.x - state.x0;
    const axis = axisOf(dx, event.y - state.y0, options.slop);
    if (axis === null) return stay(state);
    if (axis === "y") return stay({ phase: "ignored", id: state.id });
    return stay({ phase: "swiping", id: state.id, x0: state.x0, dx, trail: [{ x: event.x, t: event.t }] });
  }

  if (state.phase === "ignored") return stay(event.type === "up" ? idle : state);

  const dx = event.x - state.x0;
  if (event.type === "move") return stay({ ...state, dx, trail: [...state.trail, { x: event.x, t: event.t }] });

  const speed = releaseVelocity(state.trail, event.t, options.window);
  const far = Math.abs(dx) >= options.distance * options.width;
  const flicked = Math.abs(speed) >= options.velocity;
  // Far or fast commits, but a finger heading back towards the start is changing its mind.
  const returning = flicked && Math.sign(speed) !== Math.sign(dx);
  return { state: idle, outcome: (far || flicked) && !returning ? "commit" : "revert" };
}

/** Runs a whole recorded gesture and reports whether it committed. */
export function replay(samples: PointerSample[], options: Options = DEFAULTS): boolean {
  let state: Swipe = idle;
  let committed = false;
  for (const sample of samples) {
    const next = step(state, sample, options);
    state = next.state;
    committed ||= next.outcome === "commit";
  }
  return committed;
}

/** The version most first attempts write: act as soon as the finger is far enough sideways. */
export function naiveReplay(samples: PointerSample[], options: Options = DEFAULTS): boolean {
  let x0: number | null = null;
  for (const sample of samples) {
    if (sample.type === "down") x0 = sample.x;
    else if (x0 !== null && sample.type === "move" && Math.abs(sample.x - x0) >= options.distance * options.width) return true;
  }
  return false;
}
