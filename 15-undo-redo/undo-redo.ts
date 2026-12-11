import { realClock } from "../lib/clock.js";
/**
 * Command history with optional coalesce so a burst of typing becomes one undo step.
 */

export type Command<S> = {
  id: string;
  label: string;
  apply(state: S): S;
  invert(stateBefore: S): Command<S>;
  coalesce?(next: Command<S>): Command<S> | null;
};

export type HistoryStackOptions = {
  limit?: number;
  coalesceWindowMs?: number;
  now?: () => number;
};

export type HistoryStack<S> = {
  readonly state: S;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly undoDepth: number;
  readonly redoDepth: number;
  execute(command: Command<S>): void;
  undo(): void;
  redo(): void;
  beginTransaction(): void;
  commitTransaction(label?: string): void;
};

type Entry<S> = { command: Command<S>; before: S; at: number };

export function createHistoryStack<S>(
  initial: S,
  opts: HistoryStackOptions = {},
): HistoryStack<S> {
  const limit = opts.limit ?? 100;
  const coalesceWindowMs = opts.coalesceWindowMs ?? 0;
  const now = opts.now ?? realClock().now;

  let state = initial;
  const undoStack: Entry<S>[] = [];
  const redoStack: Entry<S>[] = [];
  let tx: { before: S; commands: Command<S>[] } | null = null;

  return {
    get state() {
      return state;
    },
    get canUndo() {
      return undoStack.length > 0;
    },
    get canRedo() {
      return redoStack.length > 0;
    },
    get undoDepth() {
      return undoStack.length;
    },
    get redoDepth() {
      return redoStack.length;
    },
    beginTransaction() {
      if (tx) throw new Error("transaction already open");
      tx = { before: state, commands: [] };
    },
    commitTransaction(label = "transaction") {
      if (!tx) throw new Error("no open transaction");
      const { before, commands } = tx;
      tx = null;
      if (commands.length === 0) return;
      const after = state;
      const composite: Command<S> = {
        id: `tx-${commands.map((c) => c.id).join("+")}`,
        label,
        apply: (st) => commands.reduce((acc, c) => c.apply(acc), st),
        invert: () => ({ id: `inv-tx`, label: `undo ${label}`, apply: () => before, invert: () => composite }),
      };
      undoStack.push({ command: composite, before, at: now() });
      if (undoStack.length > limit) undoStack.shift();
      redoStack.length = 0;
      state = after;
    },
    execute(command: Command<S>) {
      if (tx) {
        state = command.apply(state);
        tx.commands.push(command);
        return;
      }
      const t = now();
      const top = undoStack[undoStack.length - 1];
      if (
        top &&
        coalesceWindowMs > 0 &&
        t - top.at <= coalesceWindowMs &&
        top.command.coalesce
      ) {
        const merged = top.command.coalesce(command);
        if (merged) {
          // Re-apply from the pre-coalesce baseline.
          state = top.before;
          state = merged.apply(state);
          top.command = merged;
          top.at = t;
          redoStack.length = 0;
          return;
        }
      }

      const before = state;
      state = command.apply(state);
      undoStack.push({ command, before, at: t });
      if (undoStack.length > limit) undoStack.shift();
      redoStack.length = 0;
    },
    undo() {
      const entry = undoStack.pop();
      if (!entry) return;
      const after = state;
      state = entry.before;
      const inverse = entry.command.invert(entry.before);
      // Store redo as re-apply of original command from restored state.
      redoStack.push({
        command: {
          id: entry.command.id,
          label: entry.command.label,
          apply: () => after,
          invert: () => inverse,
        },
        before: state,
        at: now(),
      });
    },
    redo() {
      const entry = redoStack.pop();
      if (!entry) return;
      const before = state;
      state = entry.command.apply(state);
      undoStack.push({
        command: {
          id: entry.command.id,
          label: entry.command.label,
          apply: () => state,
          invert: () => ({
            id: `inv-${entry.command.id}`,
            label: "inverse",
            apply: () => before,
            invert: () => entry.command,
          }),
        },
        before,
        at: now(),
      });
    },
  };
}

export function insertTextCommand(
  chunk: string,
): Command<{ text: string }> {
  return {
    id: `ins-${chunk}`,
    label: "insert",
    apply(state) {
      return { text: state.text + chunk };
    },
    invert(stateBefore) {
      return {
        id: `del-${chunk}`,
        label: "delete",
        apply: () => stateBefore,
        invert: () => insertTextCommand(chunk),
      };
    },
    coalesce(next) {
      if (!next.id.startsWith("ins-")) return null;
      const nextChunk = next.id.slice(4);
      return insertTextCommand(chunk + nextChunk);
    },
  };
}

export function createBranchingHistory<S>(initial: S, _opts: { now?: () => number } = {}) {
  const log: Command<S>[] = [];
  let state = initial;
  const replay = () => {
    state = log.reduce((acc, c) => c.apply(acc), initial);
  };
  return {
    get state() {
      return state;
    },
    get commands(): readonly Command<S>[] {
      return log;
    },
    execute(command: Command<S>) {
      log.push(command);
      state = command.apply(state);
    },
    undo() {
      if (log.pop()) replay();
    },
    undoSelective(index: number) {
      if (index < 0 || index >= log.length) throw new Error(`no command at ${index}`);
      log.splice(index, 1);
      replay();
    },
  };
}
