import { describe, expect, it } from "vitest";

describe("Challenge 1 — exhaustive-deps checker", () => {
  it("flags missing dependency", async () => {
    // @ts-expect-error challenge
    const { checkExhaustiveDeps } = await import("./react-keys-lists-effects.js");
    const issues = checkExhaustiveDeps({
      bodyRefs: ["userId", "page"],
      depArray: ["userId"],
    });
    expect(issues).toContain("page");
  });
});

describe("Challenge 2 — layout vs effect ordering", () => {
  it("runs layout before effects", async () => {
    // @ts-expect-error challenge
    const { createPhaseModel } = await import("./react-keys-lists-effects.js");
    const p = createPhaseModel();
    p.scheduleLayout("L");
    p.scheduleEffect("E");
    expect(p.flush()).toEqual(["L", "E"]);
  });
});
