import type { Rng } from "../../../lib/rng.js";

export type Spec = [number, number, number];
export type Decl = { spec: Spec; layer: number | null; important: boolean; order: number };

export function compareSpec(a: Spec, b: Spec): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

// ponytail: one origin (author), no inline styles or scoping
export function cascadeWinner(decls: Decl[]): Decl {
  const layerRank = (d: Decl) => {
    const r = d.layer === null ? Infinity : d.layer;
    return d.important ? -r : r;
  };
  return decls.reduce((best, d) => {
    const by =
      Number(d.important) - Number(best.important) ||
      layerRank(d) - layerRank(best) ||
      compareSpec(d.spec, best.spec) ||
      d.order - best.order;
    return by > 0 ? d : best;
  });
}

export type Override = { target: Spec; natural: Spec };

export function makeOverrides(rng: Rng, n: number): Override[] {
  return Array.from({ length: n }, () => ({
    target: [0, rng.int(1, 4), rng.int(0, 2)] as Spec,
    natural: [0, rng.int(1, 2), rng.int(0, 1)] as Spec,
  }));
}

export type OverrideOutcome = { wins: number; needImportant: number; orderDependent: number };

export function overrideOutcome(overrides: Override[], layered: boolean): OverrideOutcome {
  const LIB = layered ? 1 : null;
  const APP = layered ? 3 : null;
  let wins = 0;
  let needImportant = 0;
  let orderDependent = 0;
  for (const o of overrides) {
    const lib: Decl = { spec: o.target, layer: LIB, important: false, order: 0 };
    const appAfter: Decl = { spec: o.natural, layer: APP, important: false, order: 1 };
    const appBefore: Decl = { ...appAfter, order: -1 };
    const after = cascadeWinner([lib, appAfter]) === appAfter;
    const before = cascadeWinner([lib, appBefore]) === appBefore;
    if (after && before) wins++;
    else if (after) orderDependent++;
    else needImportant++;
  }
  return { wins, needImportant, orderDependent };
}

export type StyleMode = "runtime CSS-in-JS" | "extracted CSS + custom property";

export function createStyler(mode: StyleMode) {
  const rules = new Set<string>(mode === "runtime CSS-in-JS" ? [] : [".bar{width:var(--w)}"]);
  return {
    render(widths: number[]) {
      let inserted = 0;
      let styleWrites = 0;
      for (const w of widths) {
        if (mode === "runtime CSS-in-JS") {
          const rule = `.bar-${w}{width:${w}px}`;
          if (!rules.has(rule)) {
            rules.add(rule);
            inserted++;
          }
        } else styleWrites++;
      }
      return { inserted, styleWrites, held: rules.size };
    },
  };
}
