import { describe, expect, it } from "vitest";
import { boundApprovals, canonical, createShop, digestOf, type Action } from "./approval-that-still-means-yes.js";

const refund: Action = { tool: "refund", args: { order: "o-7", amount: 40 }, target: "o-7", version: 3 };

function setup(options: Parameters<typeof createShop>[0] = {}) {
  const shop = createShop(options);
  const approvals = boundApprovals(shop.world, 100);
  const request = approvals.propose("lee", refund);
  return { ...shop, approvals, request };
}

describe("canonical text", () => {
  it("ignores key order", () => {
    expect(canonical({ b: 1, a: [true, null, { d: "x", c: 2 }] })).toBe('{"a":[true,null,{"c":2,"d":"x"}],"b":1}');
    expect(digestOf({ version: 3, target: "o-7", args: { amount: 40, order: "o-7" }, tool: "refund" })).toBe(digestOf(refund));
  });

  it("refuses numbers JSON cannot carry", () => {
    expect(() => canonical({ amount: Number.NaN })).toThrow(RangeError);
  });
});

describe("a bound approval", () => {
  it("runs the reviewed action once and repeats the answer", () => {
    const { approvals, request, state } = setup();
    approvals.approve(request.id, "mira", request.digest);
    expect(approvals.run(request.id, refund)).toEqual({ ok: true, result: "refunded 40" });
    expect(approvals.run(request.id, refund)).toEqual({ ok: true, result: "refunded 40" });
    expect(state.paid).toEqual([40]);
  });

  it("keeps its own copy, so editing the proposal changes nothing", () => {
    const shop = createShop();
    const approvals = boundApprovals(shop.world, 100);
    const action = structuredClone(refund);
    const request = approvals.propose("lee", action);
    (action.args as { amount: number }).amount = 4000;
    approvals.approve(request.id, "mira", request.digest);
    expect(approvals.run(request.id, action)).toEqual({ ok: false, reason: "changed after approval" });
    expect(shop.state.paid).toEqual([]);
  });

  it("checks who approves and what they saw", () => {
    const { approvals, request } = setup();
    expect(approvals.approve(request.id, "lee", request.digest)).toEqual({ ok: false, reason: "own request" });
    expect(approvals.approve(request.id, "eve", request.digest)).toEqual({ ok: false, reason: "not allowed to approve" });
    expect(approvals.approve(request.id, "mira", "another")).toEqual({ ok: false, reason: "reviewed something else" });
    expect(approvals.run(request.id, refund)).toEqual({ ok: false, reason: "not approved" });
  });

  it("expires", () => {
    const { approvals, request, state } = setup();
    state.time = 100;
    expect(approvals.approve(request.id, "mira", request.digest)).toEqual({ ok: false, reason: "expired" });
  });

  it("finishes after a lost reply without paying twice", () => {
    const { approvals, request, state } = setup({ loseFirstReply: true });
    approvals.approve(request.id, "mira", request.digest);
    expect(() => approvals.run(request.id, refund)).toThrow("lost");
    state.time = 1_000; // long after expiry, and the record has moved on
    expect(approvals.run(request.id, refund)).toEqual({ ok: true, result: "refunded 40" });
    expect(state.paid).toEqual([40]);
  });

  it("checks everything again when the first attempt never arrived", () => {
    const { approvals, request, state } = setup({ dropFirstCall: true });
    approvals.approve(request.id, "mira", request.digest);
    expect(() => approvals.run(request.id, refund)).toThrow("never arrived");
    state.time = 100;
    expect(approvals.run(request.id, refund)).toEqual({ ok: false, reason: "expired" });
    expect(state.paid).toEqual([]);
  });

  it("does not pay again when another request dealt with the order meanwhile", () => {
    const { approvals, request, state } = setup({ dropFirstCall: true });
    approvals.approve(request.id, "mira", request.digest);
    expect(() => approvals.run(request.id, refund)).toThrow("never arrived");
    const second = approvals.propose("lee", refund);
    approvals.approve(second.id, "sam", second.digest);
    expect(approvals.run(second.id, refund)).toEqual({ ok: true, result: "refunded 40" });
    expect(approvals.run(request.id, refund)).toEqual({ ok: false, reason: "record changed since review" });
    expect(state.paid).toEqual([40]);
  });

  it("reads the record version itself", () => {
    const shop = createShop();
    const request = boundApprovals(shop.world, 100).propose("lee", { ...refund, version: 99 });
    expect(request.action.version).toBe(3);
  });

  it("property: in any order of calls, at most one effect, and only the reviewed one", () => {
    let seed = 11;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const users = ["lee", "mira", "sam", "eve"];
    let paidRuns = 0;
    for (let round = 0; round < 500; round++) {
      const { approvals, request, state } = setup({ loseFirstReply: random(2) === 0, dropFirstCall: random(3) === 0 });
      for (let step = 0; step < 12; step++) {
        const op = random(8);
        if (op < 3) approvals.approve(request.id, users[random(4)]!, random(4) === 0 ? "stale" : request.digest);
        else if (op < 6) {
          const amount = random(3) === 0 ? 4000 : 40;
          const before = state.paid.length;
          try {
            approvals.run(request.id, { ...refund, args: { order: "o-7", amount } });
          } catch {
            // a lost call or a lost reply
          }
          // Money only moves while the approval is still in date.
          if (state.paid.length > before) expect(state.time).toBeLessThan(request.expiresAt);
        } else if (op === 6) state.time += random(60);
        else if (random(4) === 0) state.version++;
      }
      expect(state.paid.length).toBeLessThanOrEqual(1);
      expect(state.paid.every((amount) => amount === 40)).toBe(true);
      paidRuns += state.paid.length;
    }
    expect(paidRuns).toBeGreaterThan(100);
  });
});
