/**
 * Theming runtime cost — FOUC frames without pre-hydration theme vs blocker script.
 */

export type ThemeMode = "light" | "dark" | "system";

export type BootResult = {
  strategy: "no-blocker" | "inline-blocker";
  /** Frames painted with wrong theme before correction. */
  foucFrames: number;
  appliedTheme: "light" | "dark";
  contrastFailures: number;
};

export type ThemingModel = {
  setUserPref(mode: ThemeMode): void;
  setSystem(prefers: "light" | "dark"): void;
  /** Boot without inline blocker: first paint uses default, then JS corrects. */
  bootWithoutBlocker(defaultTheme?: "light" | "dark"): BootResult;
  /** Inline blocker reads pref before first paint. */
  bootWithBlocker(): BootResult;
  /** Simple contrast audit: fail if fg===bg. */
  auditContrast(pairs: Array<{ fg: string; bg: string }>): number;
};

export function createThemingModel(): ThemingModel {
  let user: ThemeMode = "system";
  let system: "light" | "dark" = "light";

  const resolve = (): "light" | "dark" => {
    if (user === "system") return system;
    return user;
  };

  return {
    setUserPref(mode) {
      user = mode;
    },
    setSystem(prefers) {
      system = prefers;
    },
    bootWithoutBlocker(defaultTheme = "light") {
      const applied = resolve();
      // First paint default, then hydration flips → FOUC frames.
      const foucFrames = defaultTheme === applied ? 0 : 2;
      return {
        strategy: "no-blocker",
        foucFrames,
        appliedTheme: applied,
        contrastFailures: 0,
      };
    },
    bootWithBlocker() {
      const applied = resolve();
      return {
        strategy: "inline-blocker",
        foucFrames: 0,
        appliedTheme: applied,
        contrastFailures: 0,
      };
    },
    auditContrast(pairs) {
      let failures = 0;
      for (const p of pairs) {
        if (p.fg.toLowerCase() === p.bg.toLowerCase()) failures++;
      }
      return failures;
    },
  };
}

export function themeRepaint(opts: { contain: boolean; nodes: number; islandNodes?: number }) {
  const island = Math.min(opts.nodes, opts.islandNodes ?? Math.ceil(opts.nodes / 10));
  return { painted: opts.contain ? island : opts.nodes };
}

export function resolveTheme(opts: { user: ThemeMode; system: "light" | "dark" }): "light" | "dark" {
  return opts.user === "system" ? opts.system : opts.user;
}
