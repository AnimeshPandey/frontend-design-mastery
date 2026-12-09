/**
 * Optimistic updates with snapshot rollback on failure.
 */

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
  confirm(id: string): void {
    const op = this.pending.get(id);
    if (!op) throw new Error(`unknown optimistic op: ${id}`);
    this.pending.delete(id);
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
