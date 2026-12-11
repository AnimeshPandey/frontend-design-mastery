/**
 * RTL reflow layout model — logical vs physical property bug counts.
 */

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
