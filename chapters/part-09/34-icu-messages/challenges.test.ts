import { describe, expect, it } from "vitest";

describe("Challenge 1 — select + plural nesting", () => {
  it("formats nested select/plural", async () => {
    // @ts-expect-error challenge
    const { formatIcu } = await import("./icu-messages.js");
    const text = formatIcu(
      "{gender, select, female {{count, plural, one {She has # item} other {She has # items}}} other {{count, plural, one {They have # item} other {They have # items}}}}",
      { gender: "female", count: 2 },
      "en",
    );
    expect(text).toMatch(/She has 2 items/);
  });
});

describe("Challenge 2 — pseudo-localization", () => {
  it("pads and brackets strings", async () => {
    // @ts-expect-error challenge
    const { pseudoLocalize } = await import("./icu-messages.js");
    const out = pseudoLocalize("Save");
    expect(out.startsWith("[")).toBe(true);
    expect(out.length).toBeGreaterThan(4);
  });
});
