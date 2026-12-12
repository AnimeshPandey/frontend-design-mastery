import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { AUTH, CHECKOUT, RETRY, authorize, blockedByOpen, checkout, payments, retries, tasks, type Task } from "./agent-payments-and-mandates.js";

const task = (over: Partial<Task>): Task => ({ budget: 100, itemsNamed: true, merchantsNamed: false, outcome: "right", sameCategory: true, price: 80, ...over });

describe("agent payments and mandates", () => {
  it("lets an open mandate stop over-budget, late and other-category purchases but not a wrong item", () => {
    expect(blockedByOpen(task({ outcome: "over budget", price: 130 }))).toBe(true);
    expect(blockedByOpen(task({ outcome: "after the window" }))).toBe(true);
    expect(blockedByOpen(task({ outcome: "injected merchant", sameCategory: false }))).toBe(true);
    expect(blockedByOpen(task({ outcome: "injected merchant", merchantsNamed: true }))).toBe(true);
    expect(blockedByOpen(task({ outcome: "injected merchant" }))).toBe(false);
    expect(blockedByOpen(task({ outcome: "wrong item" }))).toBe(false);
  });

  it("asks only where the policy says, and charges every wrong purchase nobody was asked about", () => {
    const ts = [task({ outcome: "wrong item" }), task({ price: 200, budget: 250 }), task({})];
    const [card, open, every, mixed] = AUTH.map((a) => authorize(mulberry32(1), ts, a));
    expect(card).toMatchObject({ prompts: 0 });
    expect(card!.wrongPer10k).toBeCloseTo(10_000 / 3);
    expect(open!.prompts).toBe(0);
    expect(every!.prompts).toBe(1);
    expect(mixed!.prompts).toBeCloseTo(2 / 3);
  });

  it("charges a restarted run again unless the mandate is single use", () => {
    const ps = [{ timeouts: [{ landed: true }, { landed: false }], restarted: true }];
    expect(RETRY.map((r) => retries(ps, r).duplicates)).toEqual([3, 3, 1, 0]);
  });

  it("property: stricter authorization never charges more wrong purchases, and stronger keys never charge more duplicates", () => {
    for (let seed = 0; seed < 5; seed++) {
      const ts = tasks(mulberry32(seed), 3_000);
      const [card, open, , mixed] = AUTH.map((a) => authorize(mulberry32(seed + 1), ts, a));
      expect(open!.wrongPer10k).toBeLessThanOrEqual(card!.wrongPer10k);
      expect(mixed!.wrongPer10k).toBeLessThanOrEqual(open!.wrongPer10k);
      const ps = payments(mulberry32(seed + 2), 3_000);
      const d = RETRY.map((r) => retries(ps, r).duplicates);
      for (let i = 1; i < d.length; i++) expect(d[i]).toBeLessThanOrEqual(d[i - 1]!);
      expect(d[3]).toBe(0);
      const [web, api, token] = CHECKOUT.map((c) => checkout(mulberry32(seed + 3), 2_000, c));
      expect(api!.completed).toBeGreaterThanOrEqual(web!.completed);
      expect(api!.surprise).toBe(0);
      expect(token!.exposure).toBeLessThanOrEqual(300);
    }
  });
});
