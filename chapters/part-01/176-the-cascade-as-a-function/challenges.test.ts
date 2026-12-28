import { describe, expect, it } from "vitest";
import type { Sheet } from "./the-cascade-as-a-function.js";

const sheet: Sheet = {
  layers: ["reset", "components"],
  declarations: [
    { name: "reset", layer: "reset", important: true, specificity: [0, 0, 1] },
    { name: "button", layer: "components", specificity: [0, 1, 0] },
    { name: "primary", layer: "components", important: true, specificity: [0, 2, 0] },
    { name: "page", specificity: [1, 0, 0] },
  ],
};

describe("Challenge 1: explain the whole contest", () => {
  it("lists the declarations from the winner down", async () => {
    // @ts-expect-error challenge
    const { ranking } = await import("./the-cascade-as-a-function.js");
    expect(ranking(sheet)).toEqual(["reset", "primary", "page", "button"]);
    expect(ranking({ declarations: [] })).toEqual([]);
  });
});

describe("Challenge 2: find the !important that does nothing", () => {
  it("names the important declarations that would not change the result without it", async () => {
    // @ts-expect-error challenge
    const { pointlessImportant } = await import("./the-cascade-as-a-function.js");
    expect(pointlessImportant(sheet)).toEqual(["primary"]);
    expect(pointlessImportant({ declarations: [{ name: "only", important: true }] })).toEqual(["only"]);
    expect(pointlessImportant({ declarations: [{ name: "a", important: true }, { name: "b" }] })).toEqual([]);
  });
});
