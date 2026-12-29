import { describe, expect, it } from "vitest";

describe("Challenge 1: how many clean rows before you can claim it", () => {
  it("gives the smallest clean sample whose bound is within the rate", async () => {
    // @ts-expect-error challenge
    const { samplesNeeded, upperBound } = await import("./extraction-that-knows-when-to-ask.js");
    expect(samplesNeeded(0.05)).toBe(73);
    expect(samplesNeeded(0.01)).toBe(381);
    expect(samplesNeeded(0.001)).toBe(3838);
    for (const rate of [0.02, 0.004]) {
      const n = samplesNeeded(rate);
      expect(upperBound(0, n)).toBeLessThanOrEqual(rate);
      expect(upperBound(0, n - 1)).toBeGreaterThan(rate);
    }
  });
});

describe("Challenge 2: three reads and a vote", () => {
  it("takes what most reads agree on, and names the fields with no majority", async () => {
    // @ts-expect-error challenge
    const { majority } = await import("./extraction-that-knows-when-to-ask.js");
    const row = { supplier: "Verity Print", number: "INV-1", date: "2026-03-01", currency: "EUR", lines: [{ qty: 1, unitCents: 500 }], totalCents: 500 };
    expect(majority([row, { ...row, number: "INV-7" }, row])).toEqual({ row, disputed: [] });
    expect(majority([{ ...row, totalCents: 900 }, row, row])).toEqual({ row, disputed: [] });
    expect(majority([row, { ...row, date: "2026-01-03" }, { ...row, date: "2026-01-30" }])).toEqual({ row: null, disputed: ["date"] });
    // Two wrong reads that agree outvote the right one.
    expect(majority([row, { ...row, date: "2026-01-03" }, { ...row, date: "2026-01-03" }]).row.date).toBe("2026-01-03");
  });
});
