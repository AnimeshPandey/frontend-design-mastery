import { describe, expect, it } from "vitest";

type Child = { kind: "element" | "text"; slot?: string };

describe("Challenge 1 — slot assignment", () => {
  it("assigns light-DOM children to named and default slots, with fallback", async () => {
    // @ts-expect-error challenge
    const { assignSlots } = await import("./web-components-and-shadow-dom.js");
    const children: Child[] = [
      { kind: "element", slot: "title" },
      { kind: "text" },
      { kind: "element" },
      { kind: "element", slot: "missing" },
      { kind: "element", slot: "title" },
      { kind: "element", slot: "actions" },
    ];
    const slots = [{ name: "title" }, {}, { name: "actions" }, { name: "title" }, { name: "footer" }];
    expect(assignSlots(children, slots)).toEqual({
      assigned: [[0, 4], [1, 2], [5], [], []],
      showsFallback: [false, false, false, true, true],
      unassigned: [3],
    });
    expect(assignSlots([{ kind: "text" }], [{ name: "x" }])).toEqual({ assigned: [[]], showsFallback: [true], unassigned: [0] });
  });
});

describe("Challenge 2 — form-associated custom element", () => {
  it("joins form submission, validation and reset like a native control", async () => {
    // @ts-expect-error challenge
    const { createForm, createControl } = await import("./web-components-and-shadow-dom.js");
    const form = createForm();
    const date = createControl({ name: "date", required: true, defaultValue: "" });
    const note = createControl({ name: "note", required: false, defaultValue: "hi" });
    const off = createControl({ name: "off", required: false, defaultValue: "x" });
    const nameless = createControl({ name: "", required: false, defaultValue: "y" });
    for (const c of [date, note, off, nameless]) form.add(c);
    off.setDisabled(true);
    expect(date.validity()).toEqual({ valueMissing: true, customError: false, valid: false });
    expect(form.submit()).toBeNull();
    date.setValue("2026-12-11");
    expect(form.submit()).toEqual([["date", "2026-12-11"], ["note", "hi"]]);
    date.setCustomValidity("Weekends only");
    expect([date.validity().customError, form.submit()]).toEqual([true, null]);
    date.setCustomValidity("");
    form.reset();
    expect([date.value(), note.value(), date.validity().valueMissing]).toEqual(["", "hi", true]);
  });
});
