/**
 * Challenges for chapter 06.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — stale-while-revalidate", () => {
  it("serves stale body while marking background revalidate", async () => {
    // @ts-expect-error challenge export
    const { evaluateSWR } = await import("./http-cache-headers.js");
    const r = evaluateSWR(
      { url: "/a" },
      {
        url: "/a",
        status: 200,
        headers: { "cache-control": "max-age=10, stale-while-revalidate=60" },
        storedAt: 0,
        body: "old",
      },
      40_000,
    );
    expect(r.outcome).toBe("STALE");
    expect(r.revalidateInBackground).toBe(true);
    expect(r.body).toBe("old");
  });
});

describe("Challenge 2 — Vary keying", () => {
  it("misses when Vary header values differ", async () => {
    // @ts-expect-error challenge export
    const { cacheKey } = await import("./http-cache-headers.js");
    const a = cacheKey(
      { url: "/a", headers: { accept: "text/html" } },
      { vary: "Accept" },
    );
    const b = cacheKey(
      { url: "/a", headers: { accept: "application/json" } },
      { vary: "Accept" },
    );
    expect(a).not.toBe(b);
  });
});
