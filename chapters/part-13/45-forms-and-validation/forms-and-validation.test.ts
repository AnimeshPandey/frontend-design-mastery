import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { createFormStore, interleavings, typeAndValidate } from "./forms-and-validation.js";

describe("form store", () => {
  const names = Array.from({ length: 50 }, (_, i) => `f${i}`);

  it("form-level state re-renders every field on each keystroke", () => {
    const form = createFormStore(names, "form-level");
    form.setValue("f3", "a");
    form.setValue("f3", "ab");
    expect(form.totalRenders()).toBe(100);
    expect(form.value("f3")).toBe("ab");
  });

  it("field subscriptions re-render only the edited field", () => {
    const form = createFormStore(names, "field-subscriptions");
    form.setValue("f3", "a");
    form.setValue("f9", "b");
    expect(form.totalRenders()).toBe(2);
  });
});

describe("async validation", () => {
  it("last response wins shows a result for an older value when responses arrive out of order", () => {
    const stale = Array.from({ length: 50 }, (_, s) => typeAndValidate(mulberry32(s), "abc", "none")).find((r) => r.stale);
    expect(stale).toBeDefined();
    expect(stale!.shown!.value).not.toBe("abc");
  });

  it("property: the guard never shows a stale result and always ends on the final value", () => {
    const rng = mulberry32(7);
    for (let n = 0; n < 2_000; n++) {
      const word = "abcdefghij".slice(0, rng.int(1, 10));
      const r = typeAndValidate(rng, word, "latest", [0, 100, 200][n % 3]);
      expect(r.stale).toBe(false);
      expect(r.shown?.value).toBe(word);
    }
  });

  it("debounce cuts requests without making results stale", () => {
    const plain = interleavings(mulberry32(1), 500, "latest");
    const debounced = interleavings(mulberry32(1), 500, "latest", 200);
    expect(debounced.requestsPerRun).toBeLessThan(plain.requestsPerRun);
    expect(debounced.stale).toBe(0);
  });
});
