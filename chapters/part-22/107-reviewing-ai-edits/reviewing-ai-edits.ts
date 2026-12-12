import type { Rng } from "../../../lib/rng.js";

export type Hunk = { start: number; end: number; added: number };
export type UserEdit = { at: number; kind: "insert" | "delete" | "change" };
export type AiEdit = { lines: number; hunks: Hunk[]; seconds: number; user: UserEdit[]; ambiguous: boolean[] };

// Hunks replace lines [start, end) of the file the model read; user edits arrive while it generates.
export function aiEdits(rng: Rng, n: number): AiEdit[] {
  return Array.from({ length: n }, () => {
    const lines = rng.int(120, 600);
    const hunks: Hunk[] = [];
    let at = rng.int(0, 40);
    for (let h = rng.int(1, 6); h > 0 && at < lines - 10; h--) {
      const len = rng.int(1, 8);
      hunks.push({ start: at, end: at + len, added: rng.int(1, 10) });
      at += len + rng.int(5, 80);
    }
    const seconds = rng.int(4, 40);
    const user: UserEdit[] = [];
    for (let t = rng.int(0, 12); t < seconds; t += rng.int(3, 12)) {
      const near = hunks[rng.int(0, hunks.length - 1)]!;
      const pos = rng.next() < 0.3 ? Math.max(0, near.start + rng.int(-5, 5)) : rng.int(0, lines - 1);
      user.push({ at: pos, kind: (["insert", "delete", "change"] as const)[rng.int(0, 2)]! });
    }
    return { lines, hunks, seconds, user, ambiguous: hunks.map(() => rng.next() < 0.05) };
  });
}

export const APPLY = ["replace the whole file", "patch by line number", "search for the hunk's text and replace it", "three-way merge from the version the model read"] as const;
export type Apply = (typeof APPLY)[number];

const inside = (u: UserEdit, h: Hunk) => u.at >= h.start && u.at < h.end;
const shift = (u: UserEdit) => (u.kind === "insert" ? 1 : u.kind === "delete" ? -1 : 0);

export function apply(e: AiEdit, how: Apply) {
  let lost = 0;
  let wrong = 0;
  let failed = 0;
  let conflicts = 0;
  if (how === APPLY[0]) lost = e.user.length;
  for (const [i, h] of e.hunks.entries()) {
    const touched = e.user.filter((u) => inside(u, h));
    if (how === APPLY[1]) {
      const moved = e.user.filter((u) => u.at < h.start).reduce((s, u) => s + shift(u), 0);
      if (moved !== 0) wrong++;
      else lost += touched.length;
    }
    if (how === APPLY[2] && (e.ambiguous[i] || e.user.some((u) => u.at >= h.start - 1 && u.at <= h.end))) failed++;
    if (how === APPLY[3] && touched.length > 0) conflicts++;
  }
  return { lost, wrong, failed, conflicts };
}

export function applying(es: AiEdit[], how: Apply) {
  const sum = { lost: 0, wrong: 0, failed: 0, conflicts: 0, userEdits: 0, hunks: 0 };
  for (const e of es) {
    const r = apply(e, how);
    sum.lost += r.lost;
    sum.wrong += r.wrong;
    sum.failed += r.failed;
    sum.conflicts += r.conflicts;
    sum.userEdits += e.user.length;
    sum.hunks += e.hunks.length;
  }
  return sum;
}

export const TOKENS_PER_LINE = 10;
export const SPEED = 60;
export const SPECULATIVE = 13;

// Per-hunk failure rates and per-edit elision rates are illustrative, after Aider's and Cursor's reports.
export const FORMATS = [
  { how: "rewrite the whole file", fails: 0, elides: 0.03, speculative: false },
  { how: "rewrite the whole file, speculative edits", fails: 0, elides: 0.03, speculative: true },
  { how: "search and replace blocks", fails: 0.04, elides: 0, speculative: false },
  { how: "unified diff with line numbers", fails: 0.25, elides: 0, speculative: false },
] as const;
export type Format = (typeof FORMATS)[number];

export function format(rng: Rng, es: AiEdit[], f: Format) {
  let tokens = 0;
  let seconds = 0;
  let retries = 0;
  let elided = 0;
  for (const e of es) {
    const changed = e.hunks.reduce((s, h) => s + (h.end - h.start) + h.added, 0) * TOKENS_PER_LINE;
    const whole = (e.lines - e.hunks.reduce((s, h) => s + h.end - h.start - h.added, 0)) * TOKENS_PER_LINE;
    const out = f.how.startsWith("rewrite") ? whole : f.how.startsWith("search") ? changed + 40 * e.hunks.length : changed + 60 * e.hunks.length;
    const added = e.hunks.reduce((s, h) => s + h.added, 0) * TOKENS_PER_LINE;
    tokens += out;
    seconds += f.speculative ? added / SPEED + (out - added) / (SPEED * SPECULATIVE) : out / SPEED;
    if (e.hunks.some(() => rng.next() < f.fails)) retries++;
    if (rng.next() < f.elides) elided++;
  }
  return { tokens: tokens / es.length, seconds: seconds / es.length, retries: retries / es.length, elided: elided / es.length };
}

export const REVIEW = ["accept or reject the whole change", "accept or reject each hunk"] as const;
export type Review = (typeof REVIEW)[number];

export type Change = { wanted: boolean[] };
export function changes(rng: Rng, n: number): Change[] {
  return Array.from({ length: n }, () => ({ wanted: Array.from({ length: rng.int(1, 12) }, () => rng.next() < 0.85) }));
}

// Skimming a whole change notices an unwanted hunk 60% of the time; reading hunk by hunk, 90%.
export function review(rng: Rng, cs: Change[], how: Review) {
  let shipped = 0;
  let discarded = 0;
  let seconds = 0;
  let hunks = 0;
  for (const c of cs) {
    hunks += c.wanted.length;
    if (how === REVIEW[0]) {
      const noticed = c.wanted.filter((w) => !w && rng.next() < 0.6).length;
      seconds += 8 + 2 * c.wanted.length;
      if (noticed <= c.wanted.length / 4) shipped += c.wanted.filter((w) => !w).length;
      else discarded += c.wanted.filter((w) => w).length;
    } else {
      seconds += 5 * c.wanted.length;
      for (const w of c.wanted) if (!w && rng.next() >= 0.9) shipped++;
    }
  }
  return { shippedPer1000: (shipped / hunks) * 1_000, discardedPer1000: (discarded / hunks) * 1_000, seconds: seconds / cs.length };
}

export type LineHunk = { at: number; remove: number; insert: string[] };

export function diffHunks(a: string[], b: string[]): LineHunk[] {
  const L = Array.from({ length: a.length + 1 }, () => new Int32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) L[i]![j] = a[i] === b[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  const hunks: LineHunk[] = [];
  let cur: LineHunk | null = null;
  for (let i = 0, j = 0; i < a.length || j < b.length; ) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      cur = null;
      i++;
      j++;
      continue;
    }
    if (!cur) hunks.push((cur = { at: i, remove: 0, insert: [] }));
    if (j < b.length && (i === a.length || L[i]![j + 1]! >= L[i + 1]![j]!)) cur.insert.push(b[j++]!);
    else (cur.remove++, i++);
  }
  return hunks;
}

const MARK = { mine: "<<<<<<< mine", split: "=======", theirs: ">>>>>>> theirs" };

export function merge3(base: string[], mine: string[], theirs: string[]) {
  const all = [...diffHunks(base, mine).map((h) => ({ ...h, side: 0 })), ...diffHunks(base, theirs).map((h) => ({ ...h, side: 1 }))].sort((x, y) => x.at - y.at || x.side - y.side);
  const lines: string[] = [];
  let conflicts = 0;
  let pos = 0;
  for (let k = 0; k < all.length; ) {
    const group = [all[k++]!];
    const start = group[0]!.at;
    let end = start + group[0]!.remove;
    while (k < all.length && (all[k]!.at < end || group.some((g) => g.at === all[k]!.at))) {
      end = Math.max(end, all[k]!.at + all[k]!.remove);
      group.push(all[k++]!);
    }
    const version = (side: number) => {
      const out: string[] = [];
      let p = start;
      for (const h of group.filter((g) => g.side === side)) {
        out.push(...base.slice(p, h.at), ...h.insert);
        p = h.at + h.remove;
      }
      return [...out, ...base.slice(p, end)];
    };
    lines.push(...base.slice(pos, start));
    const [m, t] = [version(0), version(1)];
    const sides = new Set(group.map((g) => g.side));
    if (sides.size === 1) lines.push(...(sides.has(0) ? m : t));
    else if (m.join("\n") === t.join("\n")) lines.push(...m);
    else (lines.push(MARK.mine, ...m, MARK.split, ...t, MARK.theirs), conflicts++);
    pos = end;
  }
  return { lines: [...lines, ...base.slice(pos)], conflicts };
}
