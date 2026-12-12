/**
 * RTL reflow layout model — logical vs physical property bug counts.
 */

import type { Rng } from "../../../lib/rng.js";
export type Box = {
  id: string;
  /** Physical props (buggy under RTL). */
  left?: number;
  right?: number;
  marginLeft?: number;
  marginRight?: number;
  /** Logical props. */
  insetInlineStart?: number;
  insetInlineEnd?: number;
  marginInlineStart?: number;
  marginInlineEnd?: number;
};

export type LayoutResult = {
  /** Computed inline-start edge in LTR coordinates after mirroring. */
  inlineStart: number;
  inlineEnd: number;
  usedPhysical: boolean;
  bug: boolean;
};

export type ReflowModel = {
  setDir(dir: "ltr" | "rtl"): void;
  dir(): "ltr" | "rtl";
  layout(box: Box, containerWidth: number): LayoutResult;
  /** Count physical-only boxes that break under RTL. */
  audit(boxes: Box[]): { physicalBugs: number; logicalOk: number };
  reflowCost(boxes: number): number;
};

export function createReflowModel(initial: "ltr" | "rtl" = "ltr"): ReflowModel {
  let dir: "ltr" | "rtl" = initial;

  const hasPhysical = (b: Box) =>
    b.left !== undefined ||
    b.right !== undefined ||
    b.marginLeft !== undefined ||
    b.marginRight !== undefined;

  const hasLogical = (b: Box) =>
    b.insetInlineStart !== undefined ||
    b.insetInlineEnd !== undefined ||
    b.marginInlineStart !== undefined ||
    b.marginInlineEnd !== undefined;

  return {
    setDir(d) {
      dir = d;
    },
    dir: () => dir,
    layout(box, containerWidth) {
      const physical = hasPhysical(box);
      if (hasLogical(box)) {
        const start = box.insetInlineStart ?? box.marginInlineStart ?? 0;
        const end = box.insetInlineEnd ?? box.marginInlineEnd ?? 0;
        if (dir === "ltr") {
          return {
            inlineStart: start,
            inlineEnd: containerWidth - end,
            usedPhysical: false,
            bug: false,
          };
        }
        // RTL: inline-start is on the right.
        return {
          inlineStart: containerWidth - start,
          inlineEnd: end,
          usedPhysical: false,
          bug: false,
        };
      }
      // Physical only.
      const left = box.left ?? box.marginLeft ?? 0;
      const right = box.right ?? box.marginRight ?? 0;
      const bug = dir === "rtl"; // physical left stays left — wrong for RTL chrome.
      return {
        inlineStart: left,
        inlineEnd: containerWidth - right,
        usedPhysical: true,
        bug,
      };
    },
    audit(boxes) {
      let physicalBugs = 0;
      let logicalOk = 0;
      const prev = dir;
      dir = "rtl";
      for (const b of boxes) {
        const r = this.layout(b, 1000);
        if (r.bug) physicalBugs++;
        else if (!hasPhysical(b) || hasLogical(b)) logicalOk++;
      }
      dir = prev;
      return { physicalBugs, logicalOk };
    },
    reflowCost(boxes) {
      // Locale switch forces style/layout proportional to box count.
      return boxes * (dir === "rtl" ? 2 : 1);
    },
  };
}

export const CHAR_PX = 8;
export const PAD_PX = 24;
export const GAP_PX = 8;
export const BAR_PX = 760;
export const FIXED_PX = 128;
export const MORE_PX = 56;
export type Toolbar = { lens: number[]; noise: number[] };

export function toolbars(rng: Rng, n: number): Toolbar[] {
  return Array.from({ length: n }, () => {
    const k = 4 + Math.floor(rng.next() * 4);
    return { lens: Array.from({ length: k }, () => 4 + Math.floor(rng.next() * 10)), noise: Array.from({ length: k }, () => rng.next()) };
  });
}

export const EXPANSIONS = [
  { name: "English", factor: 1 },
  { name: "30% longer", factor: 1.3 },
  { name: "60% longer", factor: 1.6 },
];

// Short labels grow most in translation, so they get an extra 30%.
export function labelPx(len: number, factor: number, noise: number): number {
  const f = factor === 1 ? 1 : factor * (0.8 + 0.4 * noise) * (len <= 6 ? 1.3 : 1);
  return Math.round(len * f) * CHAR_PX + PAD_PX;
}

export const TOOLBAR_LAYOUTS = [
  { how: "fixed 128 px buttons", cost: "labels cut off" },
  { how: "buttons sized to content, wrapping", cost: "toolbars that grow a second row" },
  { how: "buttons sized to content, overflow menu", cost: "buttons moved into More" },
] as const;

export function toolbarIssues(bars: Toolbar[], layout: number, factor: number): number {
  let n = 0;
  for (const b of bars) {
    const w = b.lens.map((len, i) => labelPx(len, factor, b.noise[i]!));
    if (layout === 0) n += w.filter((x) => x > FIXED_PX).length;
    else {
      const total = w.reduce((a, x) => a + x, 0) + GAP_PX * (w.length - 1);
      if (total <= BAR_PX) continue;
      if (layout === 1) n++;
      else {
        let used = MORE_PX;
        let fit = 0;
        while (fit < w.length && used + w[fit]! + GAP_PX <= BAR_PX) used += w[fit++]! + GAP_PX;
        n += w.length - fit;
      }
    }
  }
  return n;
}

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const LTR = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/;

export function bidiReorder(text: string, base: "ltr" | "rtl" = "ltr") {
  const runs: { text: string; dir: "ltr" | "rtl" }[] = [];
  const add = (chunk: string, dir: "ltr" | "rtl") => {
    const last = runs.at(-1);
    if (last && last.dir === dir) last.text += chunk;
    else if (chunk) runs.push({ text: chunk, dir });
  };
  let neutrals = "";
  for (const ch of text) {
    const dir = RTL.test(ch) ? "rtl" : LTR.test(ch) ? "ltr" : null;
    if (dir === null) {
      neutrals += ch;
      continue;
    }
    const prev = runs.at(-1)?.dir ?? base;
    add(neutrals, prev === dir ? dir : base);
    neutrals = "";
    add(ch, dir);
  }
  add(neutrals, base);
  const ordered = base === "rtl" ? [...runs].reverse() : runs;
  const visual = ordered.map((r) => (r.dir === "rtl" ? [...r.text].reverse().join("") : r.text)).join("");
  return { runs, visual };
}

export function localeFontCls(opts: { beforeHeight: number; afterHeight: number; linesBelow?: number; viewportHeight?: number }): number {
  const vh = opts.viewportHeight ?? 800;
  const lines = opts.linesBelow ?? 10;
  const delta = Math.abs(opts.afterHeight - opts.beforeHeight);
  if (delta === 0) return 0;
  const impact = Math.min(1, (lines * opts.afterHeight + delta * lines) / vh);
  const distance = Math.min(1, (delta * lines) / vh);
  return impact * distance;
}
