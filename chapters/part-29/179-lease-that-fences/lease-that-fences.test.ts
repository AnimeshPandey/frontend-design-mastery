import { describe, expect, it } from "vitest";
import { GUARDS, LeaseService, SCHEDULES, Store, play } from "./lease-that-fences.js";

describe("lease service", () => {
  it("refuses a second holder until the lease ends, then gives a higher token", () => {
    const leases = new LeaseService(10);
    const first = leases.acquire("A")!;
    expect(leases.acquire("B")).toBeNull();
    leases.now = 10;
    expect(leases.holds(first)).toBe(false);
    expect(leases.acquire("B")).toBe(first + 1);
  });

  it("ignores a release from a holder whose lease has passed to someone else", () => {
    const leases = new LeaseService(10);
    const first = leases.acquire("A")!;
    leases.now = 11;
    const second = leases.acquire("B")!;
    leases.release(first);
    expect(leases.holds(second)).toBe(true);
    expect(leases.acquire("C")).toBeNull();
  });
});

describe("store", () => {
  it("fenced writes refuse an older token only after a newer one has arrived", () => {
    const store = new Store("fence writes");
    const seen = store.read(2);
    expect(store.write(1, 1, seen)).toBe(true);
    expect(store.write(2, 2, seen)).toBe(true);
    expect(store.write(3, 1, seen)).toBe(false);
  });

  it("fenced reads raise the floor before any write", () => {
    const store = new Store("fence reads");
    const seen = store.read(2);
    expect(store.write(1, 1, seen)).toBe(false);
  });
});

describe("schedules", () => {
  it("loses nothing with fenced reads or compare and set", () => {
    for (const schedule of SCHEDULES) {
      expect(play("fence reads", schedule)).toBe(300);
      expect(play("compare and set", schedule)).toBe(300);
    }
  });

  it("shows where the other guards lose a write", () => {
    expect(SCHEDULES.map((s) => play("lock only", s))).toEqual([100, 100, 200]);
    expect(SCHEDULES.map((s) => play("check first", s))).toEqual([300, 100, 200]);
    expect(SCHEDULES.map((s) => play("fence writes", s))).toEqual([300, 300, 200]);
  });

  it("property: no run ends with a total other than one or both amounts", () => {
    for (const guard of GUARDS) {
      for (const schedule of SCHEDULES) expect([100, 200, 300]).toContain(play(guard, schedule));
    }
  });
});
