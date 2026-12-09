/**
 * Challenges for chapter 24.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — nonce pipeline", () => {
  it("issues a per-request nonce and allows only matching inline", async () => {
    // @ts-expect-error challenge export
    const { createNoncePipeline } = await import("./csp-and-trusted-types.js");
    const p = createNoncePipeline();
    const a = p.nextRequest();
    const b = p.nextRequest();
    expect(a.nonce).not.toBe(b.nonce);
    expect(p.allowsInline(a.nonce, a.nonce)).toBe(true);
    expect(p.allowsInline(a.nonce, b.nonce)).toBe(false);
  });
});

describe("Challenge 2 — report-only vs enforce metrics", () => {
  it("counts would-be violations without blocking in report-only", async () => {
    // @ts-expect-error challenge export
    const { createCspMode } = await import("./csp-and-trusted-types.js");
    const report = createCspMode({
      header: "script-src 'self'",
      mode: "report-only",
    });
    const r = report.attempt({ kind: "inline" });
    expect(r.allowed).toBe(true);
    expect(r.reported).toBe(true);
    const enforce = createCspMode({
      header: "script-src 'self'",
      mode: "enforce",
    });
    const e = enforce.attempt({ kind: "inline" });
    expect(e.allowed).toBe(false);
  });
});
