import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { applyChange, booleanStates, CHANGES, classify, makeApi, unionStates, type Api } from "./component-api-design.js";

const api: Api = { size: { type: ["sm", "md"], required: false }, label: { type: ["string"], required: true } };

describe("state counts", () => {
  it("counts boolean combinations against what exclusive groups allow", () => {
    expect(booleanStates(["a", "b", "c"], [["a", "b"]])).toEqual({ possible: 8, valid: 6 });
    expect(unionStates(["a", "b", "c"], [["a", "b"]])).toBe(6);
    expect(unionStates(["x", "y"], [])).toBe(4);
  });
});

describe("classify", () => {
  it("labels each kind of change", () => {
    expect(classify(api, api)).toEqual({ bump: "patch", reasons: [] });
    expect(classify(api, { ...api, size: { type: ["sm", "md", "lg"], required: false } }).bump).toBe("minor");
    expect(classify(api, { ...api, size: { type: ["sm"], required: false } }).reasons).toEqual(["size no longer accepts md"]);
    expect(classify(api, { ...api, size: { type: ["sm", "md"], required: true } }).bump).toBe("major");
    expect(classify(api, { label: api.label! }).reasons).toEqual(["removed size"]);
    expect(classify(api, { ...api, icon: { type: ["string"], required: false } }).bump).toBe("minor");
    expect(classify(api, { ...api, icon: { type: ["string"], required: true } }).bump).toBe("major");
  });

  it("property: a change and its reverse are never both non-major unless both are patch", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const before = makeApi(rng, 6);
      const after = applyChange(rng, before, CHANGES[seed % CHANGES.length]!);
      const there = classify(before, after).bump;
      const back = classify(after, before).bump;
      if (there !== "major" && back !== "major" && !(there === "patch" && back === "patch")) throw new Error(`seed ${seed}: ${there}/${back}`);
    }
  });
});
