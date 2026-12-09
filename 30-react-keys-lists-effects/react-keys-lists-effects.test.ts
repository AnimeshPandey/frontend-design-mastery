import { describe, expect, it } from "vitest";
import {
  createEffectModel,
  createLeakyEffectModel,
  reconcileList,
} from "./react-keys-lists-effects.js";

describe("keys and effects model", () => {
  it("index keys swap state on reorder", () => {
    const prev = [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ];
    const next = [
      { id: "b", label: "B" },
      { id: "a", label: "A" },
    ];
    const bad = reconcileList(prev, next, ["sa", "sb"], "index");
    expect(bad.swaps).toBeGreaterThan(0);
    expect(bad.stateByRowId.b).toBe("sa");
  });

  it("stable keys keep state with ids", () => {
    const prev = [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ];
    const next = [
      { id: "b", label: "B" },
      { id: "a", label: "A" },
    ];
    const good = reconcileList(prev, next, ["sa", "sb"], "stable");
    expect(good.swaps).toBe(0);
    expect(good.stateByRowId.a).toBe("sa");
  });

  it("cleanup prevents listener growth on unmount", () => {
    const leak = createLeakyEffectModel();
    leak.run([1]);
    leak.run([2]);
    expect(leak.listenerCount()).toBe(2);
    const clean = createEffectModel();
    clean.run([1]);
    clean.run([2]);
    clean.unmount();
    expect(clean.listenerCount()).toBe(0);
  });
});
