import { describe, expect, it } from "vitest";

describe("Challenge 1 — semver shared range", () => {
  it("shares when versions satisfy range", async () => {
    // @ts-expect-error challenge
    const { createRangedFederation } = await import("./module-federation-tradeoffs.js");
    const f = createRangedFederation();
    f.registerHost([{ name: "react", bytes: 10, version: "18.2.0", range: "^18" }]);
    f.registerRemote("a", [{ name: "react", bytes: 10, version: "18.3.0" }]);
    expect(f.bundleBytes("shared").duplicated).toEqual([]);
  });
});

describe("Challenge 2 — contract version gate", () => {
  it("rejects incompatible remote contract", async () => {
    // @ts-expect-error challenge
    const { createContractGate } = await import("./module-federation-tradeoffs.js");
    const g = createContractGate({ hostContract: 2 });
    expect(g.acceptRemote({ contract: 1 }).ok).toBe(false);
  });
});
