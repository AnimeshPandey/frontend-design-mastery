import { describe, expect, it } from "vitest";
import { fakeClock } from "../lib/clock.js";
import { createHistoryStack, insertTextCommand } from "./undo-redo.js";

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
