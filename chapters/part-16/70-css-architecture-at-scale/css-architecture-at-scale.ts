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

export const PROPERTIES = 20;
export const SCALE_STEPS = 10;
export const OFF_SCALE_VALUES = 1_000;
export const DECL_BYTES = 18;
export const NAME_BYTES = { component: 14, utility: 6, arbitrary: 12 } as const;

export type Part = Array<[prop: number, value: number]>;

// Values from SCALE_STEPS up are off the token scale, like top-[117px].
export function makeApp(rng: Rng, components: number, offScale: number): Part[][] {
  return Array.from({ length: components }, () =>
    Array.from({ length: rng.int(3, 8) }, () => {
      const part = new Map<number, number>();
      for (let d = rng.int(4, 9); d > 0; d--) {
        const prop = Math.floor(rng.next() ** 2 * PROPERTIES);
        const off = rng.next() < offScale;
        const step = rng.int(0, SCALE_STEPS - 1);
        const odd = SCALE_STEPS + rng.int(0, OFF_SCALE_VALUES - 1);
        part.set(prop, off ? odd : step);
      }
      return [...part];
    }),
  );
}

export const STYLESHEETS = [
  { how: "component classes (BEM, CSS modules)", kind: "component", offScale: 0 },
  { how: "utility classes, every value on the token scale", kind: "utility", offScale: 0 },
  { how: "utility classes, 1 in 20 values off the scale", kind: "utility", offScale: 0.05 },
  { how: "utility classes, 1 in 3 values off the scale", kind: "utility", offScale: 1 / 3 },
] as const;
export type Stylesheet = (typeof STYLESHEETS)[number];

export function stylesheetSize(app: Part[][], s: Stylesheet) {
  const parts = app.flat();
  if (s.kind === "component") {
    const decls = parts.reduce((n, p) => n + p.length, 0);
    return { rules: parts.length, cssBytes: parts.length * NAME_BYTES.component + decls * DECL_BYTES, classBytes: NAME_BYTES.component };
  }
  const name = (v: number) => (v < SCALE_STEPS ? NAME_BYTES.utility : NAME_BYTES.arbitrary);
  const used = new Map(parts.flat().map(([p, v]) => [`${p}:${v}`, v]));
  const cssBytes = [...used.values()].reduce((n, v) => n + name(v) + DECL_BYTES, 0);
  const classBytes = parts.reduce((n, p) => n + p.reduce((m, [, v]) => m + name(v), 0), 0) / parts.length;
  return { rules: used.size, cssBytes, classBytes: Math.round(classBytes * 10) / 10 };
}
