import { describe, expect, it } from "vitest";

describe("Challenge 1 — callbacks are contravariant", () => {
  it("treats new values passed to a callback as breaking and removed ones as safe", async () => {
    // @ts-expect-error challenge
    const { classifyWithCallbacks } = await import("./component-api-design.js");
    const before = {
      size: { kind: "value", type: ["sm", "md"], required: false },
      onChange: { kind: "callback", type: ["open", "closed"], required: false },
    };
    const withArg = { ...before, onChange: { kind: "callback", type: ["open", "closed", "pinned"], required: false } };
    const fewerArgs = { ...before, onChange: { kind: "callback", type: ["open"], required: false } };
    expect(classifyWithCallbacks(before, withArg)).toEqual({ bump: "major", reasons: ["onChange may now receive pinned"] });
    expect(classifyWithCallbacks(before, fewerArgs)).toEqual({ bump: "minor", reasons: ["onChange no longer receives closed"] });
    expect(classifyWithCallbacks(before, { ...before, size: { kind: "value", type: ["sm"], required: false } }).bump).toBe("major");
    expect(classifyWithCallbacks(before, before)).toEqual({ bump: "patch", reasons: [] });
  });
});

describe("Challenge 2 — deprecation lifecycle", () => {
  it("warns once per prop from the deprecating version and errors after the next major", async () => {
    // @ts-expect-error challenge
    const { createDeprecations } = await import("./component-api-design.js");
    const list = [{ prop: "color", since: "2.3.0", use: "variant" }, { prop: "big", since: "2.5.0", use: "size" }];
    const v24 = createDeprecations(list, "2.4.1");
    expect(v24.check(["color", "big", "label"])).toEqual({ warnings: ["color is deprecated since 2.3.0; use variant"], errors: [] });
    expect(v24.check(["color"])).toEqual({ warnings: [], errors: [] });
    expect(createDeprecations(list, "2.10.0").check(["big"]).warnings).toEqual(["big is deprecated since 2.5.0; use size"]);
    expect(createDeprecations(list, "3.0.0").check(["color", "label"])).toEqual({ warnings: [], errors: ["color was removed in 3.0.0; use variant"] });
    expect(createDeprecations(list, "2.2.9").check(["color"])).toEqual({ warnings: [], errors: [] });
  });
});
