import { describe, expect, it } from "vitest";

/** Settle after some turns of the microtask queue. */
const later = async <T>(value: T, turns: number, fail = false): Promise<T> => {
  for (let i = 0; i < turns; i++) await null;
  if (fail) throw value;
  return value;
};

describe("Challenge 1: allSettled", () => {
  it("reports every outcome in input order and never rejects", async () => {
    // @ts-expect-error challenge
    const { allSettled } = await import("./promise-combinators.js");
    const out = await allSettled([later("a", 5), later("b", 1, true), 3]);
    expect(out).toEqual([
      { status: "fulfilled", value: "a" },
      { status: "rejected", reason: "b" },
      { status: "fulfilled", value: 3 },
    ]);
    expect(await allSettled([])).toEqual([]);
  });
});

describe("Challenge 2: any", () => {
  it("fulfils with the first success and ignores earlier failures", async () => {
    // @ts-expect-error challenge
    const { any } = await import("./promise-combinators.js");
    expect(await any([later("x", 1, true), later("b", 3), later("a", 9)])).toBe("b");
  });

  it("rejects with an AggregateError in input order when nothing succeeds", async () => {
    // @ts-expect-error challenge
    const { any } = await import("./promise-combinators.js");
    const failures = [later("x", 9, true), later("y", 1, true)];
    const error = await any(failures).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).errors).toEqual(["x", "y"]);
    await expect(any([])).rejects.toBeInstanceOf(AggregateError);
  });
});
