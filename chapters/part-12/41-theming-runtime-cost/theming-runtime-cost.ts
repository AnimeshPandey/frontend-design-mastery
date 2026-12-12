/**
 * Theming runtime cost — FOUC frames without pre-hydration theme vs blocker script.
 */

import type { Rng } from "../../../lib/rng.js";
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

export type View = { elements: number; slow: number };

// Pages of 1,000 to 6,000 elements on devices 1x to 4x slower than a fast laptop.
export function themeViews(rng: Rng, n: number): View[] {
  return Array.from({ length: n }, () => ({ elements: 1000 + Math.floor(rng.next() * 5000), slow: 1 + rng.next() * 3 }));
}

export const STYLE_MS = 0.002;
export const PAINT_MS = 0.003;
export const SNAPSHOT_MS = 2;
export const FRAME_MS = 1000 / 60;
export const FADE_FRAMES = 15;

export const THEME_SWITCHES = [
  { how: "flip the class on html", kind: "flip" },
  { how: "flip with * { transition: colors 250ms }", kind: "fade" },
  { how: "flip inside a View Transition crossfade", kind: "vt" },
] as const;
export type ThemeSwitch = (typeof THEME_SWITCHES)[number];

// Color transitions restyle and repaint on the main thread every frame; a View Transition crossfades snapshots on the compositor.
export function switchCost(v: View, s: ThemeSwitch) {
  const full = v.elements * (STYLE_MS + PAINT_MS) * v.slow;
  const setup = s.kind === "vt" ? SNAPSHOT_MS * v.slow + full : full;
  const perFrame = s.kind === "fade" ? full : 0;
  const frames = s.kind === "flip" ? 0 : FADE_FRAMES;
  return { setup, perFrame, frames, mainMs: setup + perFrame * frames };
}

export function switchRun(vs: View[], s: ThemeSwitch) {
  const c = vs.map((v) => switchCost(v, s));
  const longest = c.map((x) => Math.max(x.setup, x.perFrame)).sort((a, b) => a - b);
  const over = c.map((x) => (x.setup > FRAME_MS ? 1 : 0) + (x.perFrame > FRAME_MS ? x.frames : 0));
  return {
    mainMs: Math.round(c.reduce((a, x) => a + x.mainMs, 0) / c.length),
    longestP75: Math.round(longest[Math.floor(longest.length * 0.75)]!),
    overBudget: Math.round((over.reduce((a, b) => a + b, 0) / over.length) * 10) / 10,
    smoothPct: s.kind === "flip" ? null : Math.round((100 * c.filter((x) => x.perFrame <= FRAME_MS).length) / c.length),
  };
}

export function themeRepaint(opts: { contain: boolean; nodes: number; islandNodes?: number }) {
  const island = Math.min(opts.nodes, opts.islandNodes ?? Math.ceil(opts.nodes / 10));
  return { painted: opts.contain ? island : opts.nodes };
}

export function resolveTheme(opts: { user: ThemeMode; system: "light" | "dark" }): "light" | "dark" {
  return opts.user === "system" ? opts.system : opts.user;
}
