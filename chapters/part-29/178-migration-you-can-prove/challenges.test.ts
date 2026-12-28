import { describe, expect, it } from "vitest";

describe("Challenge 1: amounts written the other way", () => {
  it("reads dots for thousands and a comma for decimals, as cents", async () => {
    // @ts-expect-error challenge
    const { parseEuroAmount } = await import("./migration-you-can-prove.js");
    expect(parseEuroAmount("1.200,50")).toBe(120_050);
    expect(parseEuroAmount("80")).toBe(8000);
    expect(parseEuroAmount("1200,50")).toBe(120_050);
    expect(parseEuroAmount("0,5")).toBe(50);
    expect(parseEuroAmount(" -1.000 ")).toBe(-100_000);
    for (const text of ["1,200.50", "12,345", "1.20", "1.2000", "0.500", "", "abc"]) expect(parseEuroAmount(text), text).toBeNull();
  });
});

describe("Challenge 2: what differs after the load", () => {
  it("names missing, extra and changed records by source id, sorted", async () => {
    // @ts-expect-error challenge
    const { compare } = await import("./migration-you-can-prove.js");
    const c = (sourceId: string, cents = 1, email = "e", joined = "2026-01-01") => ({ sourceId, email, cents, joined });
    const source = [c("b"), c("a"), c("d"), c("c")];
    const target = [c("e"), c("a", 2), c("b"), c("d", 1, "other")];
    expect(compare(source, target)).toEqual({ missing: ["c"], extra: ["e"], changed: ["a", "d"] });
    expect(compare([], [])).toEqual({ missing: [], extra: [], changed: [] });
    expect(compare([c("a")], [c("a")])).toEqual({ missing: [], extra: [], changed: [] });
  });
});
