import type { Rng } from "../../../lib/rng.js";

export type Op =
  | { type: "ins"; c: number; r: number; ch: string; parent: string | null }
  | { type: "del"; c: number; r: number; target: string };

type Node = { id: string; c: number; r: number; ch: string; deleted: boolean; children: string[]; parent: string | null; deletedBy?: [number, number] };

export const idOf = (c: number, r: number) => `${c}@${r}`;

/** RGA-style sequence: each character hangs off the one it was typed after; siblings sort newest first. */
export function createRga(replica: number, initial = "") {
  const nodes = new Map<string, Node>();
  const root: string[] = [];
  const seen: Record<number, number> = {};
  let clock = 0;

  const newer = (a: string, b: string) => {
    const x = nodes.get(a)!;
    const y = nodes.get(b)!;
    return y.c - x.c || y.r - x.r;
  };
  const visible = () => {
    const out: Node[] = [];
    const walk = (ids: string[]) => {
      for (const id of ids) {
        const n = nodes.get(id)!;
        if (!n.deleted) out.push(n);
        walk(n.children);
      }
    };
    walk(root);
    return out;
  };

  const doc = {
    apply(op: Op) {
      clock = Math.max(clock, op.c);
      seen[op.r] = Math.max(seen[op.r] ?? 0, op.c);
      if (op.type === "del") {
        const n = nodes.get(op.target);
        if (!n) return;
        n.deleted = true;
        n.deletedBy ??= [op.c, op.r];
        return;
      }
      const id = idOf(op.c, op.r);
      if (nodes.has(id)) return;
      nodes.set(id, { id, c: op.c, r: op.r, ch: op.ch, deleted: false, children: [], parent: op.parent });
      const siblings = op.parent === null ? root : nodes.get(op.parent)!.children;
      siblings.push(id);
      siblings.sort(newer);
    },
    insert(index: number, ch: string): Op {
      const vis = visible();
      const op: Op = { type: "ins", c: clock + 1, r: replica, ch, parent: index === 0 ? null : vis[index - 1]!.id };
      doc.apply(op);
      return op;
    },
    delete(index: number): Op {
      const op: Op = { type: "del", c: clock + 1, r: replica, target: visible()[index]!.id };
      doc.apply(op);
      return op;
    },
    text: () => visible().map((n) => n.ch).join(""),
    tombstones: () => [...nodes.values()].filter((n) => n.deleted).length,
    seen: () => ({ ...seen }),
    gc(vectors: Record<number, number>[]) {
      let removed = 0;
      for (let changed = true; changed; ) {
        changed = false;
        for (const n of nodes.values()) {
          if (!n.deletedBy || n.children.length > 0) continue;
          const [c, r] = n.deletedBy;
          if (!vectors.every((v) => (v[r] ?? 0) >= c)) continue;
          const siblings = n.parent === null ? root : nodes.get(n.parent)!.children;
          siblings.splice(siblings.indexOf(n.id), 1);
          nodes.delete(n.id);
          removed++;
          changed = true;
        }
      }
      return removed;
    },
  };
  [...initial].forEach((ch, i) => doc.apply({ type: "ins", c: i + 1, r: -1, ch, parent: i === 0 ? null : idOf(i, -1) }));
  return doc;
}

export type IndexOp = { type: "ins"; pos: number; ch: string } | { type: "del"; pos: number; ch: string };

export function applyIndexOp(text: string, op: IndexOp) {
  const pos = Math.min(op.pos, text.length);
  return op.type === "ins" ? text.slice(0, pos) + op.ch + text.slice(pos) : text.slice(0, pos) + text.slice(pos + 1);
}

export const INITIAL = "!@#$%";
const POOLS = ["ABCDEFGH", "abcdefgh", "01234567"];

/** Each replica makes `edits` concurrent edits on its own copy; returns both encodings of every edit. */
export function concurrentEdits(rng: Rng, replicas = 3, edits = 4) {
  return Array.from({ length: replicas }, (_, r) => {
    const doc = createRga(r, INITIAL);
    let text = INITIAL;
    const crdt: Op[] = [];
    const index: IndexOp[] = [];
    let next = 0;
    for (let e = 0; e < edits; e++) {
      if (text.length > 0 && rng.next() < 0.3) {
        const pos = rng.int(0, text.length - 1);
        index.push({ type: "del", pos, ch: text[pos]! });
        crdt.push(doc.delete(pos));
      } else {
        const pos = rng.int(0, text.length);
        const ch = POOLS[r]![next++]!;
        index.push({ type: "ins", pos, ch });
        crdt.push(doc.insert(pos, ch));
      }
      text = doc.text();
    }
    return { crdt, index, finalText: text, clock: crdt.length };
  });
}

/** A random interleaving of the given lists that keeps each list's own order. */
export function interleave<T>(rng: Rng, lists: T[][]): T[] {
  const cursors = lists.map(() => 0);
  const out: T[] = [];
  for (;;) {
    const open = lists.map((l, i) => i).filter((i) => cursors[i]! < lists[i]!.length);
    if (open.length === 0) return out;
    const i = open[rng.int(0, open.length - 1)]!;
    out.push(lists[i]![cursors[i]!++]!);
  }
}

export type Outcome = { converged: boolean; intentKept: boolean; tombstones: number };

function expectedSet(edits: ReturnType<typeof concurrentEdits>) {
  const set = new Set(INITIAL);
  for (const e of edits) for (const op of e.index) op.type === "ins" ? set.add(op.ch) : set.delete(op.ch);
  return [...set].sort().join("");
}
const asSet = (t: string) => [...t].sort().join("");

export function runSeed(rng: Rng) {
  const edits = concurrentEdits(rng);
  const want = expectedSet(edits);
  const orders = edits.map((_, r) => interleave(rng, edits.filter((_, o) => o !== r).map((e, k) => e.crdt.map((op, i) => ({ k, i, op })))));

  const crdtTexts: string[] = [];
  let tombstones = 0;
  const indexTexts: string[] = [];
  edits.forEach((own, r) => {
    const doc = createRga(r, INITIAL);
    for (const op of own.crdt) doc.apply(op);
    const others = edits.filter((_, o) => o !== r);
    let text = own.finalText;
    for (const { k, i, op } of orders[r]!) {
      doc.apply(op);
      text = applyIndexOp(text, others[k]!.index[i]!);
    }
    crdtTexts.push(doc.text());
    indexTexts.push(text);
    tombstones = Math.max(tombstones, doc.tombstones());
  });

  const lwwWinner = edits.reduce((best, e, r) => (e.clock * 10 + r > edits[best]!.clock * 10 + best ? r : best), 0);
  const lwwText = edits[lwwWinner]!.finalText;

  const outcome = (texts: string[]): Outcome => ({
    converged: texts.every((t) => t === texts[0]),
    intentKept: texts.every((t) => asSet(t) === want),
    tombstones,
  });
  return { crdt: outcome(crdtTexts), index: outcome(indexTexts), lww: outcome([lwwText, lwwText, lwwText]) };
}

export const createRgaWithGc = createRga;

/** True unless both words survive as contiguous runs. */
export const interleaves = (merged: string, a: string, b: string) => !(merged.includes(a) && merged.includes(b));
