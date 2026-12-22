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


export const HOP_MS = 20;
export const JITTER_MS = 60;
export const KEY_GAP_MS = 200;

export type Key = { at: number; r: number; u: number; del: boolean };

/** Each person presses a key every ~200 ms, anywhere; a fifth are deletes. */
export function liveEdits(rng: Rng, replicas = 3, keys = 20): Key[] {
  const out: Key[] = [];
  for (let r = 0, t = 0; r < replicas; r++, t = 0)
    for (let k = 0; k < keys; k++) out.push({ at: Math.round((t += -Math.log(1 - rng.next()) * KEY_GAP_MS)), r, u: rng.next(), del: rng.next() < 0.2 });
  return out.sort((a, b) => a.at - b.at || a.r - b.r);
}

/** A delay per message and destination; the last column is the server hop. */
export const hops = (rng: Rng, n: number, replicas = 3) =>
  Array.from({ length: n }, () => Array.from({ length: replicas + 1 }, () => Math.round(HOP_MS - Math.log(1 - rng.next()) * JITTER_MS)));

export const DELIVERY = [
  { how: "peer to peer, apply each edit when it arrives", kind: "arrival" },
  { how: "peer to peer, in each sender's order", kind: "sender" },
  { how: "peer to peer, hold an edit until its parent or target is here", kind: "ready" },
  { how: "one server relays edits in the order it got them", kind: "server" },
] as const;
export type Delivery = (typeof DELIVERY)[number];

const placeable = (op: Op, have: Set<string>) => (op.type === "del" ? have.has(op.target) : op.parent === null || have.has(op.parent));

// Peer messages can swap; each server connection keeps its order.
export function deliver(keys: Key[], lat: number[][], d: Delivery, replicas = 3) {
  const docs = Array.from({ length: replicas }, (_, r) => createRga(r, INITIAL));
  const have = docs.map(() => new Set([...INITIAL].map((_, i) => idOf(i + 1, -1))));
  const seq = keys.map((key, k) => keys.slice(0, k).filter((x) => x.r === key.r).length);
  const next = docs.map(() => Array<number>(replicas).fill(0));
  const held: number[][] = docs.map(() => []);
  const fifo = Array<number>(2 * replicas).fill(0);
  const ops: Op[] = [];
  const q: { t: number; k: number; to: number }[] = [];
  const push = (t: number, k: number, to: number) => {
    let i = q.length;
    while (i > 0 && q[i - 1]!.t > t) i--;
    q.splice(i, 0, { t, k, to });
  };
  let [lost, peak, wait, applied] = [0, 0, 0, 0];
  keys.forEach((key, k) => push(key.at, k, -1));
  for (let e = q.shift(); e; e = q.shift()) {
    const { t, k, to } = e;
    const r = keys[k]!.r;
    if (to === -1) {
      const len = docs[r]!.text().length;
      ops[k] = keys[k]!.del && len > 0 ? docs[r]!.delete(Math.floor(keys[k]!.u * len)) : docs[r]!.insert(Math.floor(keys[k]!.u * (len + 1)), String.fromCharCode(65 + (k % 26)));
      have[r]!.add(idOf(ops[k]!.c, r));
      if (d.kind === "server") push((fifo[r] = Math.max(fifo[r]!, t + lat[k]![replicas]!)), k, replicas);
      else for (let o = 0; o < replicas; o++) if (o !== r) push(t + lat[k]![o]!, k, o);
    } else if (to === replicas) {
      for (let o = 0; o < replicas; o++) if (o !== r) push((fifo[replicas + o] = Math.max(fifo[replicas + o]!, t + lat[k]![o]!)), k, o);
    } else {
      const h = held[to]!;
      h.push(k);
      for (let i = 0; i < h.length; i++) {
        const op = ops[h[i]!]!;
        if (d.kind === "ready" ? !placeable(op, have[to]!) : d.kind === "sender" && seq[h[i]!] !== next[to]![op.r]) continue;
        const j = h.splice(i, 1)[0]!;
        next[to]![op.r]!++;
        i = -1;
        if (!placeable(op, have[to]!)) lost++;
        else {
          docs[to]!.apply(op);
          have[to]!.add(idOf(op.c, op.r));
          [wait, applied] = [wait + t - keys[j]!.at, applied + 1];
        }
      }
      peak = Math.max(peak, h.length);
    }
  }
  const texts = docs.map((x) => x.text());
  return { agree: texts.every((x) => x === texts[0]), lost, held: peak, ms: Math.round((wait / applied) * 10) / 10 };
}
