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

const LEGACY_ELEMENTS = new Set(["before", "after", "first-line", "first-letter"]);

function splitTop(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (ch === "," && depth === 0) {
      out.push(list.slice(start, i));
      start = i + 1;
    }
  }
  return [...out, list.slice(start)].map((s) => s.trim()).filter(Boolean);
}

export function specificity(selector: string): Spec {
  const s: Spec = [0, 0, 0];
  const add = (x: Spec) => x.forEach((v, i) => (s[i] = s[i]! + v));
  const max = (args: string) => splitTop(args).map(specificity).reduce((a, b) => (compareSpec(a, b) >= 0 ? a : b), [0, 0, 0] as Spec);
  const ident = (i: number) => {
    let j = i;
    while (j < selector.length && /[\w-]/.test(selector[j]!)) j++;
    return j;
  };
  const balanced = (i: number, open: string, close: string) => {
    let depth = 0;
    for (let j = i; j < selector.length; j++) {
      if (selector[j] === open) depth++;
      else if (selector[j] === close && --depth === 0) return j;
    }
    throw new Error(`unbalanced ${open} in ${selector}`);
  };
  let i = 0;
  while (i < selector.length) {
    const ch = selector[i]!;
    if (/[\s>+~*]/.test(ch)) i++;
    else if (ch === "#") (s[0]++, (i = ident(i + 1)));
    else if (ch === ".") (s[1]++, (i = ident(i + 1)));
    else if (ch === "[") (s[1]++, (i = balanced(i, "[", "]") + 1));
    else if (ch === ":") {
      const element = selector[i + 1] === ":";
      const start = i + (element ? 2 : 1);
      const end = ident(start);
      const name = selector.slice(start, end).toLowerCase();
      i = end;
      let args: string | null = null;
      if (selector[i] === "(") {
        const close = balanced(i, "(", ")");
        args = selector.slice(i + 1, close);
        i = close + 1;
      }
      if (element || LEGACY_ELEMENTS.has(name)) s[2]++;
      else if (name === "where") continue;
      else if (args !== null && (name === "is" || name === "not" || name === "has")) add(max(args));
      else s[1]++;
    } else if (/[\w-]/.test(ch)) (s[2]++, (i = ident(i)));
    else i++;
  }
  return s;
}

export type UsageGraph = {
  routes: Record<string, string[]>;
  components: Record<string, { imports: string[]; uses: string[] }>;
  classes: Record<string, { bytes: number; definedIn: string }>;
};

export function unusedCss(g: UsageGraph): { deadClasses: string[]; unusedBytes: Record<string, number> } {
  const reach = (roots: string[]) => {
    const seen = new Set<string>();
    const stack = [...roots];
    while (stack.length) {
      const c = stack.pop()!;
      if (seen.has(c)) continue;
      seen.add(c);
      stack.push(...g.components[c]!.imports);
    }
    return seen;
  };
  const everUsed = new Set<string>();
  const unusedBytes: Record<string, number> = {};
  for (const [route, roots] of Object.entries(g.routes)) {
    const comps = reach(roots);
    const used = new Set([...comps].flatMap((c) => g.components[c]!.uses));
    used.forEach((c) => everUsed.add(c));
    unusedBytes[route] = Object.entries(g.classes).reduce((sum, [name, c]) => sum + (comps.has(c.definedIn) && !used.has(name) ? c.bytes : 0), 0);
  }
  return { deadClasses: Object.keys(g.classes).filter((c) => !everUsed.has(c)).sort(), unusedBytes };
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
