import { describe, expect, it } from "vitest";

describe("Challenge 1 — choosing a variant from client hints", () => {
  it("reads Save-Data, device memory and effective connection type, case-insensitively, in that order", async () => {
    // @ts-expect-error challenge
    const { chooseVariant } = await import("./adaptive-loading-and-device-tiers.js");
    const vary = "Save-Data, Device-Memory, Sec-CH-Device-Memory, ECT";
    expect(chooseVariant({})).toEqual({ variant: "full", reason: "default", vary });
    expect(chooseVariant({ "save-data": "on" })).toEqual({ variant: "lite", reason: "save-data", vary });
    expect(chooseVariant({ "Save-Data": "off" })).toEqual({ variant: "full", reason: "default", vary });
    expect(chooseVariant({ "Device-Memory": "2" })).toEqual({ variant: "lite", reason: "device-memory", vary });
    expect(chooseVariant({ "sec-ch-device-memory": "0.5" })).toEqual({ variant: "lite", reason: "device-memory", vary });
    expect(chooseVariant({ "Device-Memory": "4" }).variant).toBe("full");
    expect(chooseVariant({ "Device-Memory": "abc" }).variant).toBe("full");
    expect(chooseVariant({ ECT: "3g" })).toEqual({ variant: "lite", reason: "network", vary });
    expect(chooseVariant({ ect: "4g" }).variant).toBe("full");
    expect(chooseVariant({ "Save-Data": "on", "Device-Memory": "1", ECT: "2g" }).reason).toBe("save-data");
  });
});

describe("Challenge 2 — a quality governor", () => {
  it("steps quality down after sustained jank and back up after longer calm, with backoff", async () => {
    // @ts-expect-error challenge
    const { createQualityGovernor } = await import("./adaptive-loading-and-device-tiers.js");
    const g = createQualityGovernor({ levels: ["low", "medium", "high"], start: "high", dropAfter: 3, raiseAfter: 5, jankMs: 50 });
    const run = (ms: number, n: number) => {
      let last = "";
      for (let i = 0; i < n; i++) last = g.frame(ms);
      return last;
    };
    expect(run(60, 2)).toBe("high");
    expect(run(50, 1)).toBe("high");
    expect(run(60, 3)).toBe("medium");
    expect(run(10, 9)).toBe("medium");
    expect(run(10, 1)).toBe("high");
    expect(run(60, 3)).toBe("medium");
    expect(run(60, 3)).toBe("low");
    expect(run(60, 3)).toBe("low");
    expect(run(10, 39)).toBe("low");
    expect(run(10, 1)).toBe("medium");
    expect(run(10, 40)).toBe("high");
    expect(run(10, 100)).toBe("high");
    expect(g.level()).toBe("high");
  });
});
