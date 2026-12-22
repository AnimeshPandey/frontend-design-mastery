import type { Rng } from "../../../lib/rng.js";

export const MARKS = ["bold", "code", "italic"] as const;
export type Mark = (typeof MARKS)[number];
export type Run = { text: string; marks: Mark[] };
export type Block = { type: "paragraph" | "heading"; runs: Run[] };
export type Doc = Block[];
export type Step =
  | { type: "insert"; pos: number; text: string; marks: Mark[] }
  | { type: "delete"; from: number; to: number }
  | { type: "mark"; from: number; to: number; mark: Mark; on: boolean }
  | { type: "split"; pos: number };
export type StepMap = { pos: number; deleted: number; inserted: number };

const sameMarks = (a: Mark[], b: Mark[]) => a.length === b.length && a.every((m, i) => m === b[i]);
const blockText = (b: Block) => b.runs.map((r) => r.text).join("");
export const docText = (doc: Doc) => doc.map(blockText).join("\n");
export const docSize = (doc: Doc) => docText(doc).length;

export function normalize(doc: Doc): Doc {
  const out = doc.map((b) => {
    const runs: Run[] = [];
    for (const r of b.runs) {
      if (!r.text) continue;
      const last = runs.at(-1);
      if (last && sameMarks(last.marks, r.marks)) runs[runs.length - 1] = { text: last.text + r.text, marks: last.marks };
      else runs.push(r);
    }
    return { type: b.type, runs };
  });
  return out.length ? out : [{ type: "paragraph", runs: [] }];
}

export function checkInvariants(doc: Doc): string[] {
  const problems: string[] = [];
  if (!doc.length) problems.push("document has no blocks");
  doc.forEach((b, i) =>
    b.runs.forEach((r, k) => {
      if (!r.text) problems.push(`block ${i}: empty text run`);
      if (k > 0 && sameMarks(b.runs[k - 1]!.marks, r.marks)) problems.push(`block ${i}: adjacent runs share marks`);
      if (r.marks.some((m, j) => !MARKS.includes(m) || (j > 0 && r.marks[j - 1]! >= m))) problems.push(`block ${i}: marks not in schema order`);
    }),
  );
  return problems;
}

function cut(runs: Run[], at: number): [Run[], Run[]] {
  let acc = 0;
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i]!;
    if (at <= acc + r.text.length) {
      const k = at - acc;
      return [
        [...runs.slice(0, i), { text: r.text.slice(0, k), marks: r.marks }],
        [{ text: r.text.slice(k), marks: r.marks }, ...runs.slice(i + 1)],
      ];
    }
    acc += r.text.length;
  }
  return [runs, []];
}

function locate(doc: Doc, pos: number): [number, number] {
  for (let i = 0; i < doc.length; i++) {
    const len = blockText(doc[i]!).length;
    if (pos <= len) return [i, pos];
    pos -= len + 1;
  }
  return [doc.length - 1, blockText(doc.at(-1)!).length];
}

const toggle = (marks: Mark[], mark: Mark, on: boolean): Mark[] =>
  on ? [...new Set([...marks, mark])].sort() : marks.filter((m) => m !== mark);

/** Applies one step; `tidy = false` skips normalization, which is the naive baseline. */
export function applyStep(doc: Doc, step: Step, tidy = true): { doc: Doc; map: StepMap } {
  const size = docSize(doc);
  const clamp = (p: number) => Math.max(0, Math.min(size, p));
  const next = doc.slice();
  let map: StepMap;
  if (step.type === "insert" || step.type === "split") {
    const pos = clamp(step.pos);
    const [i, off] = locate(doc, pos);
    const [l, r] = cut(doc[i]!.runs, off);
    if (step.type === "insert") {
      next[i] = { type: doc[i]!.type, runs: [...l, { text: step.text, marks: [...step.marks].sort() }, ...r] };
      map = { pos, deleted: 0, inserted: step.text.length };
    } else {
      next.splice(i, 1, { type: doc[i]!.type, runs: l }, { type: "paragraph", runs: r });
      map = { pos, deleted: 0, inserted: 1 };
    }
  } else {
    const from = clamp(Math.min(step.from, step.to));
    const to = clamp(Math.max(step.from, step.to));
    const [i, a] = locate(doc, from);
    const [j, b] = locate(doc, to);
    if (step.type === "delete") {
      const [l] = cut(doc[i]!.runs, a);
      const [, r] = cut(doc[j]!.runs, b);
      next.splice(i, j - i + 1, { type: doc[i]!.type, runs: [...l, ...r] });
      map = { pos: from, deleted: to - from, inserted: 0 };
    } else {
      for (let k = i; k <= j; k++) {
        const start = k === i ? a : 0;
        const end = k === j ? b : blockText(doc[k]!).length;
        const [l, rest] = cut(doc[k]!.runs, start);
        const [mid, r] = cut(rest, end - start);
        const marked = mid.map((run) => ({ text: run.text, marks: toggle(run.marks, step.mark, step.on) }));
        next[k] = { type: doc[k]!.type, runs: [...l, ...marked, ...r] };
      }
      map = { pos: from, deleted: 0, inserted: 0 };
    }
  }
  return { doc: tidy ? normalize(next) : next, map };
}

/** assoc says which side a position sticks to when content is inserted exactly there. */
export function mapPos(m: StepMap, p: number, assoc: -1 | 1 = 1): number {
  if (p < m.pos) return p;
  if (p > m.pos + m.deleted) return p - m.deleted + m.inserted;
  return assoc < 0 ? m.pos : m.pos + m.inserted;
}

export const mapThrough = (maps: StepMap[], p: number, assoc: -1 | 1 = 1) =>
  maps.reduce((q, m) => mapPos(m, q, assoc), p);

const LETTERS = "abcdefgh";

export function randomStep(rng: Rng, doc: Doc): Step {
  const size = docSize(doc);
  const pos = rng.int(0, size);
  const kind = rng.int(0, 9);
  if (kind < 4) {
    const text = Array.from({ length: rng.int(1, 3) }, () => LETTERS[rng.int(0, 7)]).join("");
    return { type: "insert", pos, text, marks: MARKS.filter(() => rng.next() < 0.3) };
  }
  if (kind < 6) return { type: "delete", from: pos, to: Math.min(size, pos + rng.int(1, 4)) };
  if (kind < 9) return { type: "mark", from: pos, to: Math.min(size, pos + rng.int(1, 6)), mark: MARKS[rng.int(0, 2)]!, on: rng.next() < 0.7 };
  return { type: "split", pos };
}

export const sampleDoc = (): Doc => [
  { type: "heading", runs: [{ text: "Release notes", marks: [] }] },
  { type: "paragraph", runs: [{ text: "Ship the ", marks: [] }, { text: "editor", marks: ["bold"] }, { text: " on Friday", marks: [] }] },
  { type: "paragraph", runs: [{ text: "Then fix the ", marks: [] }, { text: "paste", marks: ["code"] }, { text: " bugs", marks: [] }] },
];

/** Same steps on a naive and a normalized model; counts states that break an invariant. */
export function runInvariants(rng: Rng, edits: number) {
  let naive = sampleDoc();
  let tidy = sampleDoc();
  let naiveBroken = 0;
  let tidyBroken = 0;
  let textsMatch = true;
  for (let e = 0; e < edits; e++) {
    const step = randomStep(rng, tidy);
    naive = applyStep(naive, step, false).doc;
    tidy = applyStep(tidy, step).doc;
    if (checkInvariants(naive).length) naiveBroken++;
    if (checkInvariants(tidy).length) tidyBroken++;
    if (docText(naive) !== docText(tidy)) textsMatch = false;
  }
  const runs = (d: Doc) => d.reduce((n, b) => n + b.runs.length, 0);
  return { naiveBroken, tidyBroken, naiveRuns: runs(naive), tidyRuns: runs(tidy), emptyRuns: naive.flatMap((b) => b.runs).filter((r) => !r.text).length, textsMatch, size: docSize(tidy) };
}

export function touchesInside(step: Step, from: number, to: number): boolean {
  if (step.type === "insert" || step.type === "split") return step.pos > from && step.pos < to;
  if (step.type === "delete") return step.from < to && step.to > from;
  return false;
}

/** Applies `steps` random steps that leave the selected text alone; does the selection still cover it? */
export function runSelection(rng: Rng, steps: number) {
  let doc = sampleDoc();
  const start = docText(doc).indexOf("editor");
  const want = docText(doc).slice(start, start + 6);
  let [from, to] = [start, start + 6];
  for (let applied = 0; applied < steps; ) {
    const step = randomStep(rng, doc);
    if (touchesInside(step, from, to)) continue;
    const r = applyStep(doc, step);
    doc = r.doc;
    [from, to] = [mapPos(r.map, from, 1), mapPos(r.map, to, -1)];
    applied++;
  }
  const text = docText(doc);
  return { mapped: text.slice(from, to) === want, raw: text.slice(start, start + 6) === want, shift: from - start };
}

export function mapResult(maps: StepMap[], p: number, assoc: -1 | 1 = 1): { pos: number; deleted: boolean } {
  let deleted = false;
  for (const m of maps) {
    const end = m.pos + m.deleted;
    if (m.deleted > 0 && p >= m.pos && p <= end && !(p === m.pos && assoc < 0) && !(p === end && assoc > 0)) deleted = true;
    p = mapPos(m, p, assoc);
  }
  return { pos: p, deleted };
}

export const invertMap = (m: StepMap): StepMap => ({ pos: m.pos, deleted: m.inserted, inserted: m.deleted });

export type PasteNode = { tag: string; text?: string; children?: PasteNode[] };

const BLOCKS: Record<string, Block["type"]> = { p: "paragraph", div: "paragraph", li: "paragraph", h1: "heading", h2: "heading", h3: "heading", h4: "heading", h5: "heading", h6: "heading" };
const PASTE_MARKS: Record<string, Mark> = { b: "bold", strong: "bold", i: "italic", em: "italic", code: "code" };

export function coercePaste(nodes: PasteNode[]): Doc {
  const out: Doc = [];
  let current: Block | null = null;
  const flush = () => {
    if (current?.runs.some((r) => r.text)) out.push(current);
    current = null;
  };
  const walk = (list: PasteNode[], marks: Mark[]) => {
    for (const n of list) {
      if (n.tag === "script" || n.tag === "style") continue;
      if (n.tag === "#text") {
        current ??= { type: "paragraph", runs: [] };
        current.runs.push({ text: n.text ?? "", marks });
      } else if (BLOCKS[n.tag]) {
        flush();
        current = { type: BLOCKS[n.tag]!, runs: [] };
        walk(n.children ?? [], marks);
        flush();
      } else {
        const m = PASTE_MARKS[n.tag];
        walk(n.children ?? [], m ? [...new Set([...marks, m])].sort() : marks);
      }
    }
  };
  walk(nodes, []);
  flush();
  return normalize(out);
}


export const SAVE_EVERY = 50;

export const NORMALIZE_SCOPES = [
  { how: "never (the naive model)", kind: "never" },
  { how: "whole document after every step", kind: "whole" },
  { how: "only the blocks the step changed", kind: "changed" },
  { how: `whole document every ${SAVE_EVERY} steps, before a save`, kind: "save" },
] as const;
export type NormalizeScope = (typeof NORMALIZE_SCOPES)[number];

export const longDoc = (paragraphs: number): Doc => Array.from({ length: paragraphs }, () => sampleDoc()[1]!);

export function randomSteps(rng: Rng, start: Doc, n: number): Step[] {
  const steps: Step[] = [];
  for (let doc = start; steps.length < n; ) {
    const step = randomStep(rng, doc);
    steps.push(step);
    doc = applyStep(doc, step).doc;
  }
  return steps;
}

const runCount = (d: Doc) => d.reduce((n, b) => n + b.runs.length, 0);

// applyStep copies the block list, so a block it did not change is the same object.
export function normalizeScope(start: Doc, steps: Step[], scope: NormalizeScope, every = SAVE_EVERY) {
  let doc = start;
  let checked = 0;
  let broken = 0;
  steps.forEach((step, n) => {
    const next = applyStep(doc, step, false).doc;
    if (scope.kind === "whole" || (scope.kind === "save" && (n + 1) % every === 0)) {
      checked += runCount(next);
      doc = normalize(next);
    } else if (scope.kind === "changed") {
      const old = new Set(doc);
      doc = next.map((b) => {
        if (old.has(b)) return b;
        checked += b.runs.length;
        return normalize([b])[0]!;
      });
    } else doc = next;
    if (checkInvariants(doc).length) broken++;
  });
  return { checkedPerStep: Math.round((checked / steps.length) * 10) / 10, broken, runs: runCount(doc) };
}
