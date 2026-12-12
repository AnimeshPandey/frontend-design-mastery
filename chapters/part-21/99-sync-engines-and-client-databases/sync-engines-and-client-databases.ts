import type { Rng } from "../../../lib/rng.js";

export const ISSUES = 50_000;
export const WIRE_BYTES = 400;
export const STORED_BYTES = 1_500;
export const BW = 2_500;
export const RTT = 80;
export const GAP_MS = 8_000;
export const CACHE_ROWS = 10_000;

export type View = { key: number; rows: number };
export function views(rng: Rng, n = 60): View[] {
  return Array.from({ length: n }, (_, key) => {
    const r = rng.next();
    return { key, rows: r < 0.3 ? rng.int(1, 40) : r < 0.7 ? rng.int(100, 400) : rng.int(800, 3_000) };
  });
}
export function session(rng: Rng, vs: View[], n = 50): View[] {
  return Array.from({ length: n }, () => vs[Math.floor(rng.next() ** 2 * vs.length)]!);
}

const transfer = (rows: number) => RTT + (rows * WIRE_BYTES) / BW;

export const BOOTSTRAPS = ["download the whole workspace first", "load the first view, the rest in the background", "sync only the rows open queries need"] as const;
export type Bootstrap = (typeof BOOTSTRAPS)[number];

export function boot(nav: View[], how: Bootstrap): { firstBytes: number; firstMs: number; waits: number; waitMs: number; bytes: number; stored: number } {
  const first = nav[0]!;
  if (how === "download the whole workspace first") {
    return { firstBytes: ISSUES * WIRE_BYTES, firstMs: transfer(ISSUES), waits: 0, waitMs: 0, bytes: ISSUES * WIRE_BYTES, stored: ISSUES * STORED_BYTES };
  }
  const firstMs = transfer(first.rows);
  let waits = 0;
  let waitMs = 0;
  let rows = first.rows;
  if (how === "load the first view, the rest in the background") {
    const done = firstMs + ((ISSUES - first.rows) * WIRE_BYTES) / (BW / 2);
    const seen = new Set([first.key]);
    nav.slice(1).forEach((v, i) => {
      if (firstMs + (i + 1) * GAP_MS < done && !seen.has(v.key)) {
        waits++;
        waitMs += transfer(v.rows);
        rows += v.rows;
      }
      seen.add(v.key);
    });
    return { firstBytes: first.rows * WIRE_BYTES, firstMs, waits, waitMs, bytes: (rows + ISSUES - first.rows) * WIRE_BYTES, stored: ISSUES * STORED_BYTES };
  }
  const cache = new Map<number, number>([[first.key, first.rows]]);
  let peak = first.rows;
  for (const v of nav.slice(1)) {
    if (cache.has(v.key)) {
      cache.delete(v.key);
      cache.set(v.key, v.rows);
      continue;
    }
    waits++;
    waitMs += transfer(v.rows);
    rows += v.rows;
    cache.set(v.key, v.rows);
    let held = [...cache.values()].reduce((a, b) => a + b, 0);
    for (const [k, r] of cache) {
      if (held <= CACHE_ROWS || k === v.key) break;
      cache.delete(k);
      held -= r;
    }
    peak = Math.max(peak, held);
  }
  return { firstBytes: first.rows * WIRE_BYTES, firstMs, waits, waitMs, bytes: rows * WIRE_BYTES, stored: peak * STORED_BYTES };
}

export type Row = { status: number; labels: number; est: number };
export type Op = { id: number; row: number; kind: "status" | "label" | "bump"; arg: number };

export function apply(r: Row, op: Op): Row {
  if (op.kind === "status") return { ...r, status: op.arg };
  if (op.kind === "label") return { ...r, labels: r.labels | (1 << op.arg) };
  return { ...r, est: r.est + op.arg };
}

export const SYNCS = ["send new values, last write wins", "send operations, replace rows on each poke", "send operations, rebase pending on the server"] as const;
export type Sync = (typeof SYNCS)[number];
export const HOT = 10;
export const LAG = 5;

const same = (a: Row, b: Row) => a.status === b.status && a.labels === b.labels && a.est === b.est;

export function sync(rng: Rng, how: Sync, ticks: number): { outOfStep: number; vanished: number; overwrites: number; pointsLost: number } {
  const blank = (): Row[] => Array.from({ length: HOT }, () => ({ status: 0, labels: 0, est: 0 }));
  const server = blank();
  const reference = blank();
  const confirmed = blank();
  let local = blank();
  let pending: (Op & { sent: number; values: Partial<Row> })[] = [];
  let nextId = 1;
  let outOfStep = 0;
  let vanished = 0;
  let overwrites = 0;
  const op = (row: number): Omit<Op, "id"> => {
    const r = rng.next();
    return r < 0.3 ? { row, kind: "status", arg: rng.int(0, 4) } : r < 0.65 ? { row, kind: "label", arg: rng.int(0, 29) } : { row, kind: "bump", arg: rng.int(1, 3) };
  };
  for (let t = 0; t < ticks + LAG + 1; t++) {
    const changed = new Set<number>();
    if (t < ticks && rng.next() < 0.25) {
      const m = { ...op(rng.int(0, HOT - 1)), id: nextId++ };
      const after = apply(local[m.row]!, m);
      const field = m.kind === "status" ? "status" : m.kind === "label" ? "labels" : "est";
      pending.push({ ...m, sent: t, values: { [field]: after[field] } });
      local[m.row] = after;
    }
    if (t < ticks && rng.next() < 0.4) {
      const o = { ...op(rng.int(0, HOT - 1)), id: 0 };
      server[o.row] = apply(server[o.row]!, o);
      reference[o.row] = apply(reference[o.row]!, o);
      changed.add(o.row);
    }
    let ack = 0;
    for (const m of pending) {
      if (m.sent > t - LAG) break;
      const byOp = apply(server[m.row]!, m);
      const next = how === "send new values, last write wins" ? { ...server[m.row]!, ...m.values } : byOp;
      if (!same(next, byOp)) overwrites++;
      server[m.row] = next;
      reference[m.row] = apply(reference[m.row]!, m);
      changed.add(m.row);
      ack = m.id;
    }
    pending = pending.filter((m) => m.id > ack);
    for (const r of changed) {
      confirmed[r] = { ...server[r]! };
      if (how === "send new values, last write wins") {
        if (!pending.some((m) => m.row === r)) local[r] = { ...server[r]! };
      } else if (how === "send operations, replace rows on each poke") local[r] = { ...server[r]! };
    }
    if (how === "send operations, rebase pending on the server") local = pending.reduce((rows, m) => rows.map((x, i) => (i === m.row ? apply(x, m) : x)), confirmed.map((x) => ({ ...x })));
    const intended = pending.reduce((rows, m) => rows.map((x, i) => (i === m.row ? apply(x, m) : x)), server.map((x) => ({ ...x })));
    if (local.some((x, i) => !same(x, intended[i]!))) outOfStep++;
    if (local.some((x, i) => pending.some((m) => m.row === i) && same(x, server[i]!) && !same(x, intended[i]!))) vanished++;
  }
  const pointsLost = reference.reduce((n, r, i) => n + r.est - server[i]!.est, 0);
  return { outOfStep, vanished, overwrites, pointsLost };
}

export const TX_MS = 1.5;
export const ROW_MS = 0.02;
export function writeRows(rows: number, batch: number): { transactions: number; ms: number; readWaitMs: number; redo: number } {
  const transactions = Math.ceil(rows / batch);
  return { transactions, ms: transactions * TX_MS + rows * ROW_MS, readWaitMs: TX_MS + Math.min(batch, rows) * ROW_MS, redo: Math.min(batch, rows) };
}

type SyncRow = Record<string, string | number | string[]>;
type Mutation = { id: number; key: string } & (
  | { op: "create"; value: SyncRow }
  | { op: "set"; field: string; value: string | number }
  | { op: "add"; field: string; value: string }
  | { op: "inc"; field: string; by: number }
  | { op: "delete" }
);

export function rebase(
  confirmed: Record<string, SyncRow>,
  pending: Mutation[],
  delta: { rows: Record<string, SyncRow | null>; lastMutationID: number },
): { confirmed: Record<string, SyncRow>; pending: Mutation[]; view: Record<string, SyncRow> } {
  const next = { ...confirmed };
  for (const [k, row] of Object.entries(delta.rows)) {
    if (row) next[k] = row;
    else delete next[k];
  }
  const rest = pending.filter((m) => m.id > delta.lastMutationID);
  const view = { ...next };
  for (const m of rest) {
    const row = view[m.key];
    if (m.op === "create") view[m.key] = { ...m.value };
    else if (!row) continue;
    else if (m.op === "delete") delete view[m.key];
    else if (m.op === "set") view[m.key] = { ...row, [m.field]: m.value };
    else if (m.op === "add") {
      const list = Array.isArray(row[m.field]) ? (row[m.field] as string[]) : [];
      view[m.key] = { ...row, [m.field]: list.includes(m.value) ? list : [...list, m.value] };
    } else view[m.key] = { ...row, [m.field]: Number(row[m.field] ?? 0) + m.by };
  }
  return { confirmed: next, pending: rest, view };
}

type Query = { table: string; where: Record<string, string>; limit?: number };

const covers = (c: Query, q: Query) => {
  if (c.table !== q.table || !Object.entries(c.where).every(([k, v]) => q.where[k] === v)) return false;
  if (c.limit === undefined) return true;
  return q.limit !== undefined && q.limit <= c.limit && Object.keys(q.where).length === Object.keys(c.where).length;
};

export function syncPlan(queries: (Query & { id: string })[], cached: Query[]): { fetch: string[]; local: string[] } {
  const have = [...cached];
  const fetch: string[] = [];
  const local: string[] = [];
  for (const q of queries) {
    if (have.some((c) => covers(c, q))) local.push(q.id);
    else {
      fetch.push(q.id);
      have.push(q);
    }
  }
  return { fetch, local };
}
