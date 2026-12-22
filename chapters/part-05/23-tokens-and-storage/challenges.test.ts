/**
 * Challenges for chapter 23.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — refresh-token rotation", () => {
  it("invalidates the previous refresh token on rotate", async () => {
    // @ts-expect-error challenge export
    const { createRefreshRotator } = await import("./tokens-and-storage.js");
    const r = createRefreshRotator({ refresh: "r1", access: "a1" });
    const next = r.rotate();
    expect(next.refresh).not.toBe("r1");
    expect(r.useRefresh(next.refresh)).toBe(true);
  });

  it("revokes the active token too when an old one is replayed (RFC 9700 §4.14.2)", async () => {
    // @ts-expect-error challenge export
    const { createRefreshRotator } = await import("./tokens-and-storage.js");
    const r = createRefreshRotator({ refresh: "r1", access: "a1" });
    const next = r.rotate();
    expect(r.useRefresh("r1")).toBe(false);
    expect(r.useRefresh(next.refresh)).toBe(false);
  });
});

describe("Challenge 2 — CSRF double-submit vs SameSite", () => {
  it("rejects cross-site posts without matching CSRF token", async () => {
    // @ts-expect-error challenge export
    const { createCsrfGuard } = await import("./tokens-and-storage.js");
    const g = createCsrfGuard({ sameSite: "Lax" });
    g.setSessionCookie("sid");
    g.setCsrfCookie("csrf-1");
    expect(g.validatePost({ csrfHeader: "csrf-1", site: "same" })).toBe(true);
    expect(g.validatePost({ csrfHeader: "csrf-1", site: "cross" })).toBe(false);
  });
});
