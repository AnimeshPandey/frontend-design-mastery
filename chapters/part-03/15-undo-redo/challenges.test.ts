/**
 * Challenges for chapter 15.
 */
import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";

describe("Challenge 1 — transactional multi-command", () => {
  it("undoes a transaction as a single step", async () => {
    const clock = fakeClock();
    // @ts-expect-error challenge export
    const { createHistoryStack, insertTextCommand } = await import(
      "./undo-redo.js"
    );
    const h = createHistoryStack(
      { text: "" },
      { coalesceWindowMs: 0, now: () => clock.now() },
    );
    h.beginTransaction();
    h.execute(insertTextCommand("a"));
    h.execute(insertTextCommand("b"));
    h.commitTransaction();
    expect(h.state.text).toBe("ab");
    expect(h.undoDepth).toBe(1);
    h.undo();
    expect(h.state.text).toBe("");
  });
});

describe("Challenge 2 — selective undo branches", () => {
  it("undoes a non-top command by rebuilding linear history", async () => {
    const clock = fakeClock();
    // @ts-expect-error challenge export
    const { createBranchingHistory, insertTextCommand } = await import(
      "./undo-redo.js"
    );
    const h = createBranchingHistory(
      { text: "" },
      { now: () => clock.now() },
    );
    h.execute(insertTextCommand("a"));
    h.execute(insertTextCommand("b"));
    h.execute(insertTextCommand("c"));
    h.undoSelective(1); // remove "b"
    expect(h.state.text).toBe("ac");
  });
});
