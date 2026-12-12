import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  combo,
  createMachine,
  EVENTS,
  explore,
  fetchMachine,
  flagReducer,
  flagsOf,
  isImpossible,
  noFlags,
  script,
  type FetchEvent,
} from "./state-machines-and-statecharts.js";

describe("boolean flags", () => {
  it("retrying after an error shows a spinner and the error together", () => {
    const f = (["FETCH", "REJECT", "FETCH"] as FetchEvent[]).reduce(flagReducer, noFlags);
    expect(combo(f)).toBe("loading+error");
    expect(isImpossible(f)).toBe(true);
  });

  it("a late rejection after success shows both", () => {
    const f = (["FETCH", "RESOLVE", "REJECT"] as FetchEvent[]).reduce(flagReducer, noFlags);
    expect(combo(f)).toBe("error+success");
  });
});

describe("fetch machine", () => {
  it("reaches exactly four states", () => {
    expect(fetchMachine.reachable(EVENTS).sort()).toEqual(["failure", "idle", "loading", "success"]);
  });

  it("ignores a response that arrives after cancel", () => {
    const s = (["FETCH", "CANCEL", "RESOLVE"] as FetchEvent[]).reduce(fetchMachine.transition, fetchMachine.initial);
    expect(s).toBe("idle");
  });

  it("generic machine leaves state unchanged on an unhandled event", () => {
    const m = createMachine<"a" | "b", "GO" | "STAY">({ initial: "a", states: { a: { on: { GO: "b" } }, b: {} } });
    expect(m.transition("a", "STAY")).toBe("a");
    expect(m.transition("a", "GO")).toBe("b");
    expect(m.handles("b", "GO")).toBe(false);
  });

  it("property: across seeded scripts the machine never reaches an impossible combination", () => {
    const valid = new Set(fetchMachine.reachable(EVENTS));
    for (let seed = 1; seed <= 40; seed++) {
      const events = script(mulberry32(seed), 2_000);
      let s = fetchMachine.initial;
      let bad = 0;
      for (const e of events) {
        s = fetchMachine.transition(s, e);
        if (!valid.has(s) || isImpossible(flagsOf(s))) bad++;
      }
      expect(bad).toBe(0);
      const r = explore(events);
      expect(r.machine.impossibleSteps).toBe(0);
      expect(r.machine.lateApplied).toBe(0);
      expect(r.flags.impossibleSteps).toBeGreaterThan(0);
    }
  });
});
