/**
 * Optimistic updates with snapshot rollback on failure.
 */

import type { Rng } from "../../../lib/rng.js";
export type OptimisticOp<S> = {
  id: string;
  snapshot: S;
  confirmed: boolean;
};

export class OptimisticQueue<S> {
  private state: S;
  private pending = new Map<string, OptimisticOp<S>>();

  constructor(initial: S) {
    this.state = this.clone(initial);
  }

  getState(): S {
    return this.clone(this.state);
  }

  pendingIds(): string[] {
    return [...this.pending.keys()];
  }

  /**
   * Apply an optimistic state immediately; remember a snapshot for rollback.
   */
  apply(id: string, next: S): S {
    if (this.pending.has(id)) {
      throw new Error(`optimistic op already pending: ${id}`);
    }
    this.pending.set(id, {
      id,
      snapshot: this.clone(this.state),
      confirmed: false,
    });
    this.state = this.clone(next);
    return this.getState();
  }

  /** Server ack — drop the snapshot; keep current state. */
  confirm(id: string, opts?: { server: S; merge: (local: S, server: S) => S }): void {
    const op = this.pending.get(id);
    if (!op) throw new Error(`unknown optimistic op: ${id}`);
    this.pending.delete(id);
    if (opts) this.state = this.clone(opts.merge(this.clone(this.state), this.clone(opts.server)));
  }

  /** Failure — restore exact pre-apply snapshot. */
  rollback(id: string): S {
    const op = this.pending.get(id);
    if (!op) throw new Error(`unknown optimistic op: ${id}`);
    this.state = this.clone(op.snapshot);
    this.pending.delete(id);
    return this.getState();
  }

  private clone(value: S): S {
    return structuredClone(value);
  }
}

export const ACTIONS = [
  { what: "like a post", fail: 0.002, baseMs: 80, tailMs: 120 },
  { what: "add to cart", fail: 0.01, baseMs: 100, tailMs: 200 },
  { what: "rename a file (name already taken)", fail: 0.06, baseMs: 100, tailMs: 150 },
  { what: "pay for an order", fail: 0.04, baseMs: 1200, tailMs: 1500 },
] as const;
export type Action = (typeof ACTIONS)[number];
export type Trial = { latencyMs: number; dwellMs: number; fails: boolean };

// After an optimistic success people move on, on average 2 s later.
export function trials(rng: Rng, n: number, a: Action): Trial[] {
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  return Array.from({ length: n }, () => ({ latencyMs: a.baseMs + exp(a.tailMs), dwellMs: exp(2000), fails: rng.next() < a.fail }));
}

export function optimismAudit(ts: Trial[]) {
  const failed = ts.filter((t) => t.fails);
  return {
    savedS: Math.round(ts.reduce((s, t) => s + t.latencyMs, 0) / 1000),
    seen: failed.filter((t) => t.latencyMs < t.dwellMs).length,
    missed: failed.filter((t) => t.latencyMs >= t.dwellMs).length,
  };
}

export class OrderedOptimisticQueue<S> {
  private base: S;
  private ops: { id: string; next: S; confirmed: boolean }[] = [];

  constructor(initial: S) {
    this.base = structuredClone(initial);
  }

  getState(): S {
    return structuredClone(this.ops.at(-1)?.next ?? this.base);
  }

  apply(id: string, next: S): S {
    if (this.ops.some((o) => o.id === id)) throw new Error(`optimistic op already pending: ${id}`);
    this.ops.push({ id, next: structuredClone(next), confirmed: false });
    return this.getState();
  }

  confirm(id: string): void {
    this.find(id).confirmed = true;
    while (this.ops[0]?.confirmed) this.base = this.ops.shift()!.next;
  }

  rollback(id: string): S {
    const op = this.find(id);
    this.ops = this.ops.filter((o) => o !== op);
    return this.getState();
  }

  private find(id: string) {
    const op = this.ops.find((o) => o.id === id);
    if (!op) throw new Error(`unknown optimistic op: ${id}`);
    return op;
  }
}
