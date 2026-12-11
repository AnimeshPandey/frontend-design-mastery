/**
 * Design tokens perf — CSS var theme switch vs inline style layout counts.
 */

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
