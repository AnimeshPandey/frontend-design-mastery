import { describe, expect, it } from "vitest";
import {
  createEffectModel,
  createLeakyEffectModel,
  reconcileList,
  EFFECT_DEPS,
  chatEffectRun,
} from "./react-keys-lists-effects.js";
import { mulberry32 } from "../../../lib/rng.js";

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

describe("property: state follows stable keys", () => {
  it("after any reorder, stable keys keep each row's state and index keys keep each slot's", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const prev = Array.from({ length: rng.int(1, 10) }, (_, i) => ({ id: `r${i}`, label: `row ${i}` }));
      const state = prev.map(() => (rng.next() < 0.5 ? `draft ${rng.int(0, 99)}` : ""));
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i--) {
        const j = rng.int(0, i);
        [next[i], next[j]] = [next[j]!, next[i]!];
      }
      const stable = reconcileList(prev, next, state, "stable");
      next.forEach((row) => expect(stable.stateByRowId[row.id]).toBe(state[prev.indexOf(row)]));
      expect(stable.swaps).toBe(0);
      const index = reconcileList(prev, next, state, "index");
      next.forEach((_, i) => expect(index.slotState[i]).toBe(state[i] ?? ""));
      const clean = createEffectModel();
      const leaky = createLeakyEffectModel();
      const runs = rng.int(1, 20);
      for (let k = 0; k < runs; k++) {
        const deps = [rng.int(0, 2)];
        clean.run(deps);
        leaky.run(deps);
        expect(clean.listenerCount()).toBe(1);
      }
      expect(leaky.listenerCount()).toBe(runs);
      clean.unmount();
      expect(clean.listenerCount()).toBe(0);
    }
  });
});

describe("chatEffectRun", () => {
  it("counts connections, leaked sockets and misplaced or missed messages per dependency list", () => {
    const session = { screen: [0, 0, 1, 1, 0], emits: [[], [0], [0, 1], [1], [0]] };
    expect(EFFECT_DEPS.map((x) => chatEffectRun(session, x))).toEqual([
      { opened: 5, openAtEnd: 1, wrong: 0, missed: 0 },
      { opened: 1, openAtEnd: 1, wrong: 1, missed: 2 },
      { opened: 3, openAtEnd: 3, wrong: 2, missed: 0 },
      { opened: 3, openAtEnd: 1, wrong: 0, missed: 0 },
    ]);
  });
});
