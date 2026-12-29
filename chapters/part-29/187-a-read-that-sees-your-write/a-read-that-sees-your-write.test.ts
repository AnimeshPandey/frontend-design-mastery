import { describe, expect, it } from "vitest";
import { STRATEGIES, arrivesAt, copiedUpTo, lagging, newer, replicas, saveForm, simulate, standing, visits } from "./a-read-that-sees-your-write.js";

const people = visits();
const run = (name: string) => simulate(STRATEGIES.find(([label]) => label === name)![1], people);

describe("a replica", () => {
  const copy = { name: "r", baseMs: 50, pauses: [[1_000, 3_000]] as [number, number][] };

  it("is a little behind, stops during a pause, and never goes backwards", () => {
    expect(copiedUpTo(copy, 900)).toBe(850);
    expect(copiedUpTo(copy, 2_500)).toBe(950);
    expect(copiedUpTo(copy, 3_000)).toBe(2_950);
    for (const lag of replicas()) {
      for (let at = 1_000; at < 60_000; at += 37) expect(copiedUpTo(lag, at)).toBeGreaterThanOrEqual(copiedUpTo(lag, at - 37));
    }
  });

  it("says when a commit will arrive, and it has arrived by then", () => {
    expect(arrivesAt(copy, 500, 600)).toBe(600);
    expect(arrivesAt(copy, 990, 1_010)).toBe(3_000);
    const lag = lagging("r", 30, 2_000, 20_000, 3, 100_000);
    for (let commit = 100; commit < 90_000; commit += 611) {
      const when = arrivesAt(lag, commit, commit + 1);
      expect(copiedUpTo(lag, when)).toBeGreaterThanOrEqual(commit);
    }
  });
});

describe("where the reads go", () => {
  it("shows old pages, and takes changes away again, when any replica will do", () => {
    expect(run("any replica")).toMatchObject({ reads: 6_000, stale: 397, gone: 29, onPrimary: 0 });
  });

  it("turns a short pin into a change that appears and then vanishes", () => {
    const short = run("primary for 1 s after a write");
    expect(short.stale).toBe(59);
    expect(short.gone).toBe(59);
    expect(run("primary for 5 s after a write")).toMatchObject({ stale: 0, onPrimary: 4_000 });
  });

  it("keeps reads off the primary when the request says what it has seen", () => {
    for (const name of ["replica that has my position", "the same, waiting up to 200 ms"]) {
      const out = run(name);
      expect(out.stale).toBe(0);
      expect(out.onPrimary / out.reads).toBeLessThan(0.02);
    }
    expect(run("the same, waiting up to 200 ms").longestWaitMs).toBeLessThanOrEqual(200);
  });
});

describe("after a failover", () => {
  const forks = new Map([[2, 90]]);
  const promoted = { timeline: 2, lsn: 130 };

  it("knows that a commit past the fork is lost, whatever its number says", () => {
    expect(standing({ timeline: 1, lsn: 95 }, promoted, forks)).toBe("lost");
    expect(standing({ timeline: 1, lsn: 80 }, promoted, forks)).toBe("has it");
    expect(standing({ timeline: 2, lsn: 140 }, promoted, forks)).toBe("not yet");
    expect(standing({ timeline: 2, lsn: 100 }, { timeline: 1, lsn: 200 }, forks)).toBe("not yet");
  });

  it("keeps the later timeline's position", () => {
    expect(newer({ timeline: 1, lsn: 500 }, { timeline: 2, lsn: 100 })).toEqual({ timeline: 2, lsn: 100 });
    expect(newer({ timeline: 2, lsn: 100 }, { timeline: 2, lsn: 90 })).toEqual({ timeline: 2, lsn: 100 });
  });
});

describe("a form filled from an old page", () => {
  it("puts the old value back", () => {
    const before = { name: "Ada", email: "old" };
    expect(saveForm(before, { name: "Ada L." })).toEqual({ name: "Ada L.", email: "old" });
  });
});

describe("property: a read that carries its position is never old", () => {
  it("holds for 100 different patterns of lag, where any replica does not", () => {
    const few = visits(200, 60_000);
    let oldElsewhere = 0;
    for (let seed = 1; seed <= 100; seed += 1) {
      const copies = [lagging("a", 20 + seed, 3_000, 9_000, seed, 90_000), lagging("b", 200, 5_000, 11_000, seed + 500, 90_000)];
      for (const strategy of [{ kind: "token" }, { kind: "wait", ms: 300 }] as const) {
        const out = simulate(strategy, few, copies);
        expect(out).toMatchObject({ reads: 600, stale: 0, gone: 0 });
      }
      oldElsewhere += simulate({ kind: "any" }, few, copies).stale;
    }
    expect(oldElsewhere).toBeGreaterThan(0);
  });
});
