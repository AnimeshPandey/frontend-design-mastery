import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";

describe("Challenge 1 — cross-field rules", () => {
  const rules = [
    {
      fields: ["password", "confirm"],
      target: "confirm",
      message: "Passwords do not match",
      test: (v: Record<string, string>) => v.password === v.confirm,
    },
    {
      fields: ["start", "end"],
      target: "end",
      message: "End must be on or after start",
      test: (v: Record<string, string>) => v.end! >= v.start!,
    },
  ];

  it("reports each failure on its target field", async () => {
    // @ts-expect-error challenge
    const { validateCrossField } = await import("./forms-and-validation.js");
    expect(
      validateCrossField({ password: "a", confirm: "b", start: "2026-01-02", end: "2026-01-01" }, rules),
    ).toEqual({ confirm: "Passwords do not match", end: "End must be on or after start" });
    expect(validateCrossField({ password: "a", confirm: "a", start: "1", end: "1" }, rules)).toEqual({});
  });

  it("knows which fields to revalidate when one changes", async () => {
    // @ts-expect-error challenge
    const { fieldsToRevalidate } = await import("./forms-and-validation.js");
    expect(fieldsToRevalidate(rules, "password")).toEqual(["confirm"]);
    expect(fieldsToRevalidate(rules, "end")).toEqual(["end"]);
    expect(fieldsToRevalidate(rules, "email")).toEqual([]);
  });
});

describe("Challenge 2 — autosave with version conflicts", () => {
  it("debounces saves, detects a conflict and can resolve with local values", async () => {
    // @ts-expect-error challenge
    const { createAutosave } = await import("./forms-and-validation.js");
    type Doc = { values: { title: string }; version: number };
    const clock = fakeClock();
    let server: Doc = { values: { title: "a" }, version: 1 };
    const save = (values: Doc["values"], base: number) => {
      if (base !== server.version) return { ok: false, server };
      server = { values, version: base + 1 };
      return { ok: true, version: server.version };
    };
    const a = createAutosave({ initial: server, save, clock, delay: 500 });
    a.edit({ title: "b" });
    clock.advance(300);
    a.edit({ title: "c" });
    clock.advance(500);
    expect(server).toEqual({ values: { title: "c" }, version: 2 });
    expect(a.saves()).toBe(1);
    expect(a.status()).toBe("saved");

    server = { values: { title: "theirs" }, version: 3 };
    a.edit({ title: "mine" });
    clock.advance(500);
    expect(a.status()).toBe("conflict");
    expect(a.conflict()).toEqual({ values: { title: "theirs" }, version: 3 });
    expect(server.values.title).toBe("theirs");

    a.resolve("mine");
    expect(server).toEqual({ values: { title: "mine" }, version: 4 });
    expect(a.status()).toBe("saved");
  });
});
