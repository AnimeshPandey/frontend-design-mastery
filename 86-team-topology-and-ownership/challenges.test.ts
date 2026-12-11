import { describe, expect, it } from "vitest";

const prs = (...xs: string[][]) => xs.map((modules) => ({ modules }));

describe("Challenge 1 — rebalancing ownership by swaps", () => {
  it("applies the best single swap each step and stops when none helps", async () => {
    // @ts-expect-error challenge
    const { rebalance } = await import("./team-topology-and-ownership.js");
    const two = prs(["a1", "a2"], ["a1", "a2"], ["a1", "a2"], ["b1", "b2"], ["b1", "b2"], ["b1", "b2"], ["a1"]);
    const crossed = { a1: "A", b1: "A", a2: "B", b2: "B" };
    expect(rebalance(two, crossed, 5)).toEqual({ swaps: [["a1", "b2"]], share: 0 });
    expect(rebalance(two, crossed, 0)).toEqual({ swaps: [], share: 6 / 7 });
    const three = prs(["x1", "x2", "x3"], ["y1", "y2", "y3"], ["z1", "z2", "z3"], ["x1", "x2", "x3"], ["y1", "y2", "y3"], ["z1", "z2", "z3"], ["x1", "y1"]);
    const rotated = { x1: "T1", y2: "T1", z3: "T1", y1: "T2", z2: "T2", x3: "T2", z1: "T3", x2: "T3", y3: "T3" };
    expect(rebalance(three, rotated, 10)).toEqual({ swaps: [["x1", "x3"]], share: 6 / 7 });
    expect(rotated.x1).toBe("T1");
  });
});

describe("Challenge 2 — team API violations", () => {
  it("reports imports across team boundaries that no declared interaction allows, and unowned modules", async () => {
    // @ts-expect-error challenge
    const { teamApiViolations } = await import("./team-topology-and-ownership.js");
    const own = { "checkout/state": "checkout", "checkout/api": "checkout", "search/api": "search", "design-system": "platform" };
    const deps: [string, string][] = [
      ["checkout/state", "checkout/api"],
      ["checkout/state", "search/api"],
      ["checkout/state", "design-system"],
      ["checkout/api", "legacy/utils"],
      ["checkout/state", "search/api"],
    ];
    expect(teamApiViolations(deps, own, ["checkout -> platform"])).toEqual(["checkout/state -> search/api (checkout -> search)", "unowned: legacy/utils"]);
    expect(teamApiViolations(deps, own, ["checkout -> platform", "checkout -> search"])).toEqual(["unowned: legacy/utils"]);
    expect(teamApiViolations([["design-system", "checkout/api"]], own, ["checkout -> platform"])).toEqual(["design-system -> checkout/api (platform -> checkout)"]);
  });
});
