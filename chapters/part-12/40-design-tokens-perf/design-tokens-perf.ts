/**
 * Design tokens perf — CSS var theme switch vs inline style layout counts.
 */

import type { Rng } from "../../../lib/rng.js";
export type Theme = Record<string, string>;

export type ThemeSwitchResult = {
  strategy: "css-vars" | "inline-styles";
  components: number;
  /** Forced layout / style recalc count in the model. */
  layoutCount: number;
  /** Style writes. */
  styleWrites: number;
};

export type TokenPerfModel = {
  setTheme(theme: Theme): void;
  theme(): Theme;
  /** Switch theme via CSS variables on a root (1 write). */
  switchCssVars(componentCount: number, next: Theme): ThemeSwitchResult;
  /** Switch theme by writing inline styles on every component. */
  switchInline(componentCount: number, next: Theme): ThemeSwitchResult;
};

export function createTokenPerfModel(initial: Theme = {}): TokenPerfModel {
  let theme: Theme = { ...initial };

  return {
    setTheme(t) {
      theme = { ...t };
    },
    theme: () => ({ ...theme }),
    switchCssVars(componentCount, next) {
      const keys = Object.keys(next);
      // One root style write per token + single cascade pass (model: 1 layout).
      const styleWrites = keys.length;
      theme = { ...next };
      return {
        strategy: "css-vars",
        components: componentCount,
        layoutCount: 1,
        styleWrites,
      };
    },
    switchInline(componentCount, next) {
      const keys = Object.keys(next);
      // Each component gets each token written → forced layouts scale with N.
      const styleWrites = componentCount * keys.length;
      theme = { ...next };
      return {
        strategy: "inline-styles",
        components: componentCount,
        layoutCount: componentCount,
        styleWrites,
      };
    },
  };
}

export const WRITE_MS = 0.001;
export const RESTYLE_MS = 0.002;
export const LAYOUT_MS = 0.004;

// A dashboard of widgets; a fifth of each widget's elements read the accent token.
export function dashboard(rng: Rng, widgets: number): number[] {
  return Array.from({ length: widgets }, () => 100 + Math.floor(rng.next() * 700));
}

export const TOKEN_UPDATES = [
  { how: "inline style on each element that uses it", kind: "inline" },
  { how: "--accent on :root", kind: "root" },
  { how: "--accent on the widget's root", kind: "scoped" },
  { how: "--gap on the widget's root (a layout token)", kind: "layout" },
  { how: "--gap on a fixed-size widget with contain: strict", kind: "contained" },
] as const;
export type TokenUpdate = (typeof TOKEN_UPDATES)[number];

// A changed inherited variable restyles every element below the one it is set on.
export function tokenUpdate(widgets: number[], w: number, u: TokenUpdate) {
  const page = widgets.reduce((a, b) => a + b, 0);
  const size = widgets[w]!;
  const users = Math.ceil(size / 5);
  const writes = u.kind === "inline" ? users : 1;
  const restyled = u.kind === "inline" ? users : u.kind === "root" ? page : size;
  const laidOut = u.kind === "layout" ? page : u.kind === "contained" ? size : 0;
  return { writes, restyled, laidOut, ms: writes * WRITE_MS + restyled * RESTYLE_MS + laidOut * LAYOUT_MS };
}

export function tokenRun(widgets: number[], u: TokenUpdate) {
  const r = widgets.map((_, w) => tokenUpdate(widgets, w, u));
  const mean = (f: (x: (typeof r)[number]) => number) => Math.round(r.reduce((a, x) => a + f(x), 0) / r.length);
  return { writes: mean((x) => x.writes), restyled: mean((x) => x.restyled), laidOut: mean((x) => x.laidOut), ms: Math.round((r.reduce((a, x) => a + x.ms, 0) / r.length) * 100) / 100 };
}

export function tokenBundleSize(opts: { used: string[]; graph: Record<string, number> }): number {
  let bytes = 0;
  for (const name of new Set(opts.used)) {
    const size = opts.graph[name];
    if (size === undefined) throw new Error(`unknown token: ${name}`);
    bytes += size;
  }
  return bytes;
}

export function ssrThemeSwitch(opts: { components: number; theme: string }) {
  return { classOnHtml: opts.theme, styleWrites: 0, componentsTouched: 0, components: opts.components };
}
