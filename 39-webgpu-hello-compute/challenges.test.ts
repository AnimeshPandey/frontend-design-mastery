import { describe, expect, it } from "vitest";

describe("Challenge 1 — buffer upload budget", () => {
  it("rejects uploads over budget", async () => {
    // @ts-expect-error challenge
    const { createUploadBudget } = await import("./webgpu-hello-compute.js");
    const b = createUploadBudget({ maxBytes: 100 });
    expect(b.upload(new Uint8Array(200)).ok).toBe(false);
  });
});

describe("Challenge 2 — feature detect chain", () => {
  it("orders adapter → device → queue", async () => {
    // @ts-expect-error challenge
    const { detectWebGpu } = await import("./webgpu-hello-compute.js");
    expect(detectWebGpu({ hasNavigatorGpu: false }).path).toBe("cpu");
  });
});
