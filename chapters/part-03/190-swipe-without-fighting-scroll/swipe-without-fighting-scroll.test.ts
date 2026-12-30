import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { gesture, GESTURES } from "./gestures.js";
import { axisOf, DEFAULTS, naiveReplay, releaseVelocity, replay, step, type PointerSample, type Swipe } from "./swipe-without-fighting-scroll.js";

const start: Swipe = { phase: "idle" };
const at = (type: PointerSample["type"], x: number, y: number, t: number, id = 1): PointerSample => ({ type, id, x, y, t });
const run = (samples: PointerSample[]) => {
  let state: Swipe = start;
  const outcomes: (string | null)[] = [];
  for (const sample of samples) {
    const next = step(state, sample);
    state = next.state;
    outcomes.push(next.outcome);
  }
  return { state, outcomes };
};

describe("swipe recogniser", () => {
  it("does what the person meant in every recorded gesture", () => {
    for (const g of GESTURES) expect(replay(g.samples), g.name).toBe(g.meant);
  });

  it("gets several of them wrong when it only measures distance", () => {
    expect(GESTURES.filter((g) => naiveReplay(g.samples) !== g.meant)).toHaveLength(4);
  });

  it("says nothing on the down event or inside the slop", () => {
    expect(axisOf(6, 6, 10)).toBeNull();
    const { outcomes, state } = run([at("down", 0, 0, 0), at("move", 6, 2, 16)]);
    expect(outcomes).toEqual([null, null]);
    expect(state.phase).toBe("pending");
  });

  it("keeps the axis it chose first", () => {
    const { state } = run([at("down", 0, 0, 0), at("move", 2, -30, 16), at("move", 200, -40, 32)]);
    expect(state.phase).toBe("ignored");
  });

  it("ignores a second finger", () => {
    const { state } = run([at("down", 0, 0, 0), at("move", 30, 0, 16), at("down", 300, 300, 20, 2), at("move", 0, 300, 24, 2), at("up", 0, 300, 28, 2)]);
    expect(state).toMatchObject({ phase: "swiping", id: 1, dx: 30 });
  });

  it("reverts, and never commits, when the pointer is cancelled", () => {
    const { outcomes } = run([at("down", 0, 0, 0), at("move", 200, 0, 50), at("cancel", 200, 0, 60)]);
    expect(outcomes).toEqual([null, null, "revert"]);
  });

  it("has no velocity once the finger has stopped", () => {
    const trail = [{ x: 0, t: 0 }, { x: 60, t: 80 }];
    expect(releaseVelocity(trail, 90, 100)).toBeCloseTo(60 / 90);
    expect(releaseVelocity(trail, 480, 100)).toBe(0);
  });

  it("starts over when an up event was lost, so a later click archives nothing", () => {
    const lost = [at("down", 0, 0, 0), at("move", 30, 0, 16)];
    expect(replay([...lost, at("down", 300, 0, 900), at("up", 300, 0, 960)])).toBe(false);
    const { state } = run([...lost, { ...at("down", 5, 5, 900, 2), primary: true }]);
    expect(state).toMatchObject({ phase: "pending", id: 2 });
  });

  it("does not commit when dragged back past where it started", () => {
    expect(replay(gesture([{ dx: 150, dy: 0, ms: 300 }, { dx: -180, dy: 0, ms: 150 }]))).toBe(false);
  });

  it("commits a flick that produced a single move event", () => {
    expect(replay([at("down", 0, 0, 0), at("move", 100, 0, 30), at("up", 100, 0, 38)])).toBe(true);
  });

  it("property: never commits a gesture that starts downwards, however far it then drifts", () => {
    const rng = mulberry32(190);
    for (let n = 0; n < 200; n++) {
      const g = gesture([{ dx: rng.int(-9, 9), dy: rng.int(20, 80), ms: 48 }, { dx: rng.int(-300, 300), dy: rng.int(-300, 300), ms: 200 }]);
      expect(replay(g, DEFAULTS)).toBe(false);
    }
  });
});
