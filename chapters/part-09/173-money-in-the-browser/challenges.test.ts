import { describe, expect, it } from "vitest";

describe("Challenge 1: taxByLineAndByTotal", () => {
  it("returns the tax rounded on each line and the tax rounded once on the total", async () => {
    // @ts-expect-error challenge
    const { taxByLineAndByTotal } = await import("./money-in-the-browser.js");
    expect(taxByLineAndByTotal([35n, 35n, 35n], 10n, 100n)).toEqual({ byLine: 12n, byTotal: 11n });
    expect(taxByLineAndByTotal([1000n, 2000n], 10n, 100n)).toEqual({ byLine: 300n, byTotal: 300n });
    expect(taxByLineAndByTotal([], 10n, 100n)).toEqual({ byLine: 0n, byTotal: 0n });
  });
});

describe("Challenge 2: splitRefund", () => {
  it("splits a refund by what each person paid", async () => {
    // @ts-expect-error challenge
    const { splitRefund } = await import("./money-in-the-browser.js");
    expect(splitRefund([3334n, 3333n, 3333n], 10000n)).toEqual([3334n, 3333n, 3333n]);
    expect(splitRefund([500n, 1500n], 1000n)).toEqual([250n, 750n]);
    expect(splitRefund([0n, 100n], 30n)).toEqual([0n, 30n]);
  });

  it("refuses to refund more than was paid, or a negative amount", async () => {
    // @ts-expect-error challenge
    const { splitRefund } = await import("./money-in-the-browser.js");
    expect(() => splitRefund([500n, 500n], 1001n)).toThrow(RangeError);
    expect(() => splitRefund([500n], -1n)).toThrow(RangeError);
  });
});
