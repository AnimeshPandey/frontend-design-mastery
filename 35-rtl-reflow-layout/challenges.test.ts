import { describe, expect, it } from "vitest";

describe("Challenge 1 — bidi plaintext reorder", () => {
  it("marks RTL runs", async () => {
    // @ts-expect-error challenge
    const { bidiReorder } = await import("./rtl-reflow-layout.js");
    const r = bidiReorder("Hello שלום");
    expect(r.runs.length).toBeGreaterThan(1);
  });
});

describe("Challenge 2 — CLS on locale font swap", () => {
  it("counts layout shift from font metric change", async () => {
    // @ts-expect-error challenge
    const { localeFontCls } = await import("./rtl-reflow-layout.js");
    expect(localeFontCls({ beforeHeight: 20, afterHeight: 24 })).toBeGreaterThan(0);
  });
});
