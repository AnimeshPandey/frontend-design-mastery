import { describe, expect, it } from "vitest";

describe("Challenge 1 — resize observer bridge", () => {
  it("forwards size with origin check", async () => {
    // @ts-expect-error challenge
    const { createResizeBridge } = await import("./iframe-isolation.js");
    const b = createResizeBridge({ allowedOrigin: "https://app.example" });
    b.onMessage({ origin: "https://evil", data: { h: 10 } });
    expect(b.height()).toBe(0);
    b.onMessage({ origin: "https://app.example", data: { h: 10 } });
    expect(b.height()).toBe(10);
  });
});

describe("Challenge 2 — N iframe cost model", () => {
  it("memory scales with iframe count", async () => {
    // @ts-expect-error challenge
    const { iframeCost } = await import("./iframe-isolation.js");
    expect(iframeCost(10).memoryMb).toBeGreaterThan(iframeCost(1).memoryMb);
  });
});
