import { describe, expect, it } from "vitest";

describe("Challenge 1: what changed", () => {
  it("lists the path of every added, removed or changed value", async () => {
    // @ts-expect-error challenge
    const { changedFields } = await import("./approval-that-still-means-yes.js");
    const before = { amount: 40, ship: { city: "Pune", pin: "411001" }, tags: ["a", "b"] };
    const after = { amount: 40, ship: { city: "Delhi" }, tags: ["a", "b", "c"], note: null };
    expect(changedFields(before, after)).toEqual(["note", "ship.city", "ship.pin", "tags.2"]);
    expect(changedFields(before, structuredClone(before))).toEqual([]);
    expect(changedFields({ a: 1, b: 2 }, { b: 2, a: 1 })).toEqual([]);
    expect(changedFields({ a: {} }, { a: [] })).toEqual(["a"]);
    expect(changedFields({}, { constructor: 1 })).toEqual(["constructor"]);
  });
});

describe("Challenge 2: two people for a large refund", () => {
  it("counts different people, other than the requester, who saw this action", async () => {
    // @ts-expect-error challenge
    const { enoughApprovals } = await import("./approval-that-still-means-yes.js");
    const yes = (approver: string, digest = "d1") => ({ approver, digest });
    expect(enoughApprovals("lee", "d1", [yes("mira"), yes("sam")], 2)).toBe(true);
    expect(enoughApprovals("lee", "d1", [yes("mira"), yes("mira")], 2)).toBe(false);
    expect(enoughApprovals("lee", "d1", [yes("mira"), yes("lee")], 2)).toBe(false);
    expect(enoughApprovals("lee", "d1", [yes("mira"), yes("sam", "d0")], 2)).toBe(false);
    expect(enoughApprovals("lee", "d1", [], 0)).toBe(true);
  });
});
