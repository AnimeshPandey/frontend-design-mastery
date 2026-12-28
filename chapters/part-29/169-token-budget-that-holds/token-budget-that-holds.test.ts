import { describe, expect, it } from "vitest";
import { createNaiveBudget, createTokenBudgetThatHolds } from "./token-budget-that-holds.js";

const budget = (limit = 1000, onExpiry: "release" | "charge" = "release", holdSeconds = 30) =>
  createTokenBudgetThatHolds(limit, { holdSeconds, onExpiry });

describe("check then record", () => {
  it("lets every call in flight pass the same check", () => {
    const naive = createNaiveBudget(1000);
    const ids = ["a", "b", "c", "d"];
    expect(ids.map((id) => naive.start(id, 600, 0))).toEqual([true, true, true, true]);
    for (const id of ids) naive.finish(id, 600);
    expect(naive.spent()).toBe(2400);
  });
});

describe("hold the worst case", () => {
  it("counts holds against the limit before any call has finished", () => {
    const b = budget();
    expect(b.start("a", 600, 0)).toBe(true);
    expect(b.start("b", 600, 0)).toBe(false);
    b.finish("a", 200);
    expect(b.start("b", 600, 1)).toBe(true);
    expect([b.spent(), b.held(1)]).toEqual([200, 600]);
  });

  it("property: never passes the limit when holds outlive calls", () => {
    let seed = 1;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 200; round++) {
      const b = budget(5000);
      const open = new Map<string, number>();
      for (let step = 0; step < 100; step++) {
        const worst = 1 + next(900);
        const id = `r${round}-${step}`;
        if (next(2) === 0 && b.start(id, worst, 0)) open.set(id, worst);
        const oldest = open.keys().next().value;
        if (oldest !== undefined && next(3) === 0) {
          if (next(4) === 0) b.cancel(oldest);
          else b.finish(oldest, next(open.get(oldest)! + 1));
          open.delete(oldest);
        }
        expect(b.spent() + b.held(0)).toBeLessThanOrEqual(5000);
      }
    }
  });

  it("counts a report once however often it arrives", () => {
    const b = budget();
    b.start("a", 500, 0);
    b.finish("a", 300);
    b.finish("a", 300);
    expect(b.spent()).toBe(300);
    expect(b.start("a", 500, 1)).toBe(false);
  });

  it("tells a second ask for a running call not to call again", () => {
    const b = budget();
    b.start("a", 500, 0);
    expect(b.start("a", 500, 1)).toBe(false);
    expect(b.held(1)).toBe(500);
  });

  it("frees the room when a call is cancelled", () => {
    const b = budget();
    b.start("a", 900, 0);
    b.cancel("a");
    expect(b.start("b", 900, 0)).toBe(true);
  });

  it("ignores a report for a call it never started, and bad numbers", () => {
    const b = budget();
    b.finish("ghost", 400);
    b.start("a", 500, 0);
    b.finish("a", -1);
    b.finish("a", Number.NaN);
    expect(b.spent()).toBe(0);
    expect(b.start("b", 0, 0)).toBe(false);
    expect(b.start("c", Number.POSITIVE_INFINITY, 0)).toBe(false);
  });

  it("takes back the charge when a call that expired turns out never to have run", () => {
    const b = budget(1000, "charge");
    b.start("a", 500, 0);
    b.held(30);
    b.cancel("a");
    b.cancel("a");
    expect(b.spent()).toBe(0);
    expect(b.start("a", 500, 31)).toBe(true);
  });

  it("still counts a late report after releasing the hold", () => {
    const b = budget(1000, "release");
    b.start("a", 500, 0);
    expect(b.held(30)).toBe(0);
    b.finish("a", 300);
    expect(b.spent()).toBe(300);
  });

  it("charges an unreported hold, then corrects it when the report arrives", () => {
    const b = budget(1000, "charge");
    b.start("a", 500, 0);
    expect(b.held(30)).toBe(0);
    expect(b.spent()).toBe(500);
    b.finish("a", 300);
    b.finish("a", 300);
    expect(b.spent()).toBe(300);
  });
});
