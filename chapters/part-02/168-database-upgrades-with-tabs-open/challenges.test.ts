import { describe, expect, it } from "vitest";

describe("Challenge 1: list the upgrade steps a visitor needs", () => {
  it("returns every step after their version, in order, and refuses gaps and downgrades", async () => {
    // @ts-expect-error challenge
    const { stepsToRun } = await import("./database-upgrades-with-tabs-open.js");
    expect(stepsToRun(0, 3, [3, 1, 2])).toEqual([1, 2, 3]);
    expect(stepsToRun(2, 4, [1, 2, 3, 4, 5])).toEqual([3, 4]);
    expect(stepsToRun(3, 3, [1, 2, 3])).toEqual([]);
    expect(() => stepsToRun(4, 3, [1, 2, 3, 4])).toThrow(RangeError);
    expect(() => stepsToRun(0, 3, [1, 3])).toThrow("2");
  });
});

describe("Challenge 2: say what an open call will do", () => {
  it("answers from the two versions and the connections that are open", async () => {
    // @ts-expect-error challenge
    const { openOutcome } = await import("./database-upgrades-with-tabs-open.js");
    const polite = { closesWhenAsked: true, busy: false };
    const deaf = { closesWhenAsked: false, busy: false };
    expect(openOutcome(1, 2, [])).toBe("VersionError");
    expect(openOutcome(2, 2, [deaf])).toBe("open");
    expect(openOutcome(3, 2, [])).toBe("upgrade");
    expect(openOutcome(3, 2, [polite, polite])).toBe("upgrade");
    expect(openOutcome(3, 2, [polite, deaf])).toBe("blocked");
    expect(openOutcome(3, 2, [{ closesWhenAsked: true, busy: true }])).toBe("waiting");
    expect(openOutcome(3, 2, [{ closesWhenAsked: true, busy: true }, deaf])).toBe("blocked");
  });
});
