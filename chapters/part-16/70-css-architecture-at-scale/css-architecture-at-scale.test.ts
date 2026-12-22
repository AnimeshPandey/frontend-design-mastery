import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  SCALE_STEPS,
  STYLESHEETS,
  cascadeWinner,
  compareSpec,
  createStyler,
  makeApp,
  makeOverrides,
  overrideOutcome,
  stylesheetSize,
  type Decl,
  type Part,
} from "./css-architecture-at-scale.js";

const d = (spec: [number, number, number], layer: number | null, important = false, order = 0): Decl => ({ spec, layer, important, order });

describe("cascade", () => {
  it("compares specificity left to right", () => {
    expect(compareSpec([0, 1, 0], [0, 0, 9])).toBeGreaterThan(0);
    expect(compareSpec([1, 0, 0], [0, 9, 9])).toBeGreaterThan(0);
    expect(compareSpec([0, 2, 1], [0, 2, 1])).toBe(0);
  });

  it("orders layers before specificity, unlayered last, and reverses that for !important", () => {
    const low = d([0, 4, 0], 1);
    const high = d([0, 1, 0], 2);
    const none = d([0, 0, 1], null);
    expect(cascadeWinner([low, high])).toBe(high);
    expect(cascadeWinner([low, high, none])).toBe(none);
    const li = d([0, 0, 1], 1, true);
    const hi = d([0, 5, 0], 2, true);
    const ni = d([1, 0, 0], null, true);
    expect(cascadeWinner([hi, li, ni, none])).toBe(li);
    expect(cascadeWinner([d([0, 1, 0], null, false, 2), d([0, 1, 0], null, false, 1)]).order).toBe(2);
  });

  it("counts override outcomes", () => {
    const o = [
      { target: [0, 1, 0] as [number, number, number], natural: [0, 2, 0] as [number, number, number] },
      { target: [0, 2, 0] as [number, number, number], natural: [0, 2, 0] as [number, number, number] },
      { target: [0, 3, 0] as [number, number, number], natural: [0, 1, 0] as [number, number, number] },
    ];
    expect(overrideOutcome(o, false)).toEqual({ wins: 1, needImportant: 1, orderDependent: 1 });
    expect(overrideOutcome(o, true)).toEqual({ wins: 3, needImportant: 0, orderDependent: 0 });
  });

  it("inserts a rule per new value at runtime and none when extracted", () => {
    const rt = createStyler("runtime CSS-in-JS");
    expect(rt.render([1, 2, 2])).toEqual({ inserted: 2, styleWrites: 0, held: 2 });
    expect(rt.render([2, 3])).toEqual({ inserted: 1, styleWrites: 0, held: 3 });
    expect(createStyler("extracted CSS + custom property").render([1, 2, 2])).toEqual({ inserted: 0, styleWrites: 3, held: 1 });
  });

  it("property: with layers every override wins, whatever the specificities", () => {
    for (let seed = 0; seed < 100; seed++) {
      const out = overrideOutcome(makeOverrides(mulberry32(seed), 50), true);
      if (out.wins !== 50) throw new Error(`seed ${seed}`);
    }
  });
});

describe("stylesheet growth", () => {
  it("ships a rule per element for components and a rule per distinct declaration for utilities", () => {
    const app: Part[][] = [[[[0, 1], [1, 2]]], [[[0, 1], [1, 12]], [[2, 3]]]];
    expect(STYLESHEETS.map((s) => stylesheetSize(app, s))).toEqual([
      { rules: 3, cssBytes: 132, classBytes: 14 },
      { rules: 4, cssBytes: 102, classBytes: 12 },
      { rules: 4, cssBytes: 102, classBytes: 12 },
      { rules: 4, cssBytes: 102, classBytes: 12 },
    ]);
  });

  it("draws the same elements and properties at every off-scale share", () => {
    const props = (app: Part[][]) => app.map((c) => c.map((p) => p.map(([prop]) => prop)));
    const on = makeApp(mulberry32(1), 20, 0);
    const off = makeApp(mulberry32(1), 20, 1);
    expect(props(off)).toEqual(props(on));
    expect(on.flat(2).every(([, v]) => v < SCALE_STEPS)).toBe(true);
    expect(off.flat(2).every(([, v]) => v >= SCALE_STEPS)).toBe(true);
  });
});
