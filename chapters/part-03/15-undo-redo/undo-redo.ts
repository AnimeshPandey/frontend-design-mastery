import type { Rng } from "../../../lib/rng.js";
import { realClock } from "../../../lib/clock.js";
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
      const inverse = entry.command.invert(entry.before);
      state = inverse.apply(after);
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

export type Key = { at: number; ch: string };

// About 8 keys a second, a pause after each sentence and now and then a longer one to think.
export function writing(rng: Rng, chars: number): Key[] {
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  const keys: Key[] = [];
  let at = 0;
  let words = 0;
  let sentence = 8 + Math.floor(rng.next() * 8);
  while (keys.length < chars) {
    const len = 3 + Math.floor(rng.next() * 6);
    for (let i = 0; i < len; i++) keys.push({ at: (at += 60 + exp(70)), ch: "w" });
    if (++words === sentence) {
      keys.push({ at: (at += 60 + exp(70)), ch: "." });
      at += 1000 + exp(1000);
      words = 0;
      sentence = 8 + Math.floor(rng.next() * 8);
    } else if (rng.next() < 0.03) at += 3000 + exp(2000);
    keys.push({ at: (at += 60 + exp(70)), ch: " " });
  }
  return keys;
}

export const COALESCE = [
  { how: "every keystroke", windowMs: 0, word: false },
  { how: "merge keys within 500 ms", windowMs: 500, word: false },
  { how: "merge keys within 2 s", windowMs: 2000, word: false },
  { how: "merge within a word; break after a space or a 1 s pause", windowMs: 1000, word: true },
] as const;
export type Coalesce = (typeof COALESCE)[number];

export function undoSteps(keys: Key[], c: Coalesce) {
  const sizes: number[] = [];
  keys.forEach((k, i) => {
    const prev = keys[i - 1];
    if (prev && k.at - prev.at <= c.windowMs && !(c.word && prev.ch === " ")) sizes[sizes.length - 1]!++;
    else sizes.push(1);
  });
  return { steps: sizes.length, meanChars: Math.round((keys.length / sizes.length) * 10) / 10, worstChars: Math.max(...sizes) };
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
