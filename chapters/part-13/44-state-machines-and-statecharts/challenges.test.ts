import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";

describe("Challenge 1 — hierarchical states with history", () => {
  it("returns to the last child of a compound state", async () => {
    // @ts-expect-error challenge
    const { createHierarchicalMachine } = await import("./state-machines-and-statecharts.js");
    const m = createHierarchicalMachine({
      initial: "viewing",
      states: {
        viewing: { on: { EDIT: "editing" } },
        editing: {
          initial: "text",
          history: true,
          on: { SAVE: "saving" },
          states: { text: { on: { PREVIEW: "editing.preview" } }, preview: { on: { TEXT: "editing.text" } } },
        },
        saving: { on: { DONE: "viewing" } },
      },
    });
    expect(m.value()).toBe("viewing");
    expect(m.send("EDIT")).toBe("editing.text");
    expect(m.send("PREVIEW")).toBe("editing.preview");
    expect(m.send("SAVE")).toBe("saving");
    expect(m.send("PREVIEW")).toBe("saving");
    expect(m.send("DONE")).toBe("viewing");
    expect(m.send("EDIT")).toBe("editing.preview");
  });
});

describe("Challenge 2 — delayed transitions cancel on exit", () => {
  it("a timer started by a state never fires after the state is left", async () => {
    // @ts-expect-error challenge
    const { createTimedMachine } = await import("./state-machines-and-statecharts.js");
    const clock = fakeClock();
    const m = createTimedMachine(
      {
        initial: "idle",
        states: {
          idle: { on: { SHOW: "toast" } },
          toast: { after: { 3000: "idle" }, on: { CLOSE: "idle" } },
        },
      },
      clock,
    );
    m.send("SHOW");
    clock.advance(2000);
    m.send("CLOSE");
    m.send("SHOW");
    clock.advance(1500);
    expect(m.value()).toBe("toast");
    clock.advance(1500);
    expect(m.value()).toBe("idle");
    expect(m.pendingTimers()).toBe(0);
  });
});
