import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";
import { COALESCE, createHistoryStack, insertTextCommand, undoSteps } from "./undo-redo.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("HistoryStack", () => {
  it("undo/redo are inverses for a sequence of commands", () => {
    const clock = fakeClock();
    const h = createHistoryStack(
      { text: "" },
      { coalesceWindowMs: 0, now: () => clock.now() },
    );
    const snapshots: string[] = [""];
    for (const ch of "abc") {
      h.execute(insertTextCommand(ch));
      clock.advance(10);
      snapshots.push(h.state.text);
    }
    while (h.canUndo) h.undo();
    expect(h.state.text).toBe("");
    while (h.canRedo) h.redo();
    expect(h.state.text).toBe(snapshots[snapshots.length - 1]);
  });

  it("coalesces typing within the window into one undo step", () => {
    const clock = fakeClock();
    const h = createHistoryStack(
      { text: "" },
      { coalesceWindowMs: 200, now: () => clock.now() },
    );
    for (const ch of "hi") {
      h.execute(insertTextCommand(ch));
      clock.advance(50);
    }
    expect(h.undoDepth).toBe(1);
    expect(h.state.text).toBe("hi");
    h.undo();
    expect(h.state.text).toBe("");
  });

  it("respects stack limit", () => {
    const clock = fakeClock();
    const h = createHistoryStack(
      { text: "" },
      { limit: 3, coalesceWindowMs: 0, now: () => clock.now() },
    );
    for (let i = 0; i < 5; i++) {
      h.execute(insertTextCommand(String(i)));
      clock.advance(1);
    }
    expect(h.undoDepth).toBe(3);
  });
});

describe("property: undo and redo are inverses", () => {
  it("undoing everything restores the start, redoing everything restores the end, and a new command clears redo", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const h = createHistoryStack({ text: "" }, { limit: 1_000 });
      const chunks = Array.from({ length: rng.int(1, 20) }, () => "abc".slice(0, rng.int(1, 3)));
      for (const c of chunks) h.execute(insertTextCommand(c));
      const end = h.state.text;
      expect(end).toBe(chunks.join(""));
      const undos = rng.int(0, chunks.length);
      for (let k = 0; k < undos; k++) h.undo();
      expect(h.state.text).toBe(chunks.slice(0, chunks.length - undos).join(""));
      for (let k = 0; k < undos; k++) h.redo();
      expect(h.state.text).toBe(end);
      for (let k = 0; k < chunks.length; k++) h.undo();
      expect(h.state.text).toBe("");
      h.execute(insertTextCommand("z"));
      expect(h.canRedo).toBe(false);
    }
  });
});

describe("undoSteps", () => {
  it("groups keystrokes by time window or by word", () => {
    const keys = [
      { at: 0, ch: "a" },
      { at: 100, ch: "b" },
      { at: 200, ch: " " },
      { at: 900, ch: "c" },
      { at: 3000, ch: "d" },
    ];
    expect(COALESCE.map((c) => undoSteps(keys, c))).toEqual([
      { steps: 5, meanChars: 1, worstChars: 1 },
      { steps: 3, meanChars: 1.7, worstChars: 3 },
      { steps: 2, meanChars: 2.5, worstChars: 4 },
      { steps: 3, meanChars: 1.7, worstChars: 3 },
    ]);
  });
});
