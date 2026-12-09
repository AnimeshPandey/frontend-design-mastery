import { describe, expect, it } from "vitest";
import { evaluate, type StoredResponse } from "./http-cache-headers.js";

const base = (over: Partial<StoredResponse> = {}): StoredResponse => ({
  url: "/a",
  status: 200,
  headers: { "cache-control": "max-age=60" },
  storedAt: 0,
  ...over,
});

describe("evaluate", () => {
  it("returns HIT while fresh under max-age", () => {
    const r = evaluate({ url: "/a" }, base(), 30_000);
    expect(r.outcome).toBe("HIT");
    expect(r.ageMs).toBe(30_000);
  });

  it("fresh responses never require network under policy (property)", () => {
    for (const age of [0, 1, 59_999, 60_000]) {
      const r = evaluate({ url: "/a" }, base(), age);
      if (age <= 60_000) {
        expect(r.outcome).toBe("HIT");
      } else {
        expect(r.outcome).not.toBe("HIT");
      }
    }
  });

  it("stale with ETag → REVALIDATE; without → STALE", () => {
    const withTag = evaluate(
      { url: "/a" },
      base({ headers: { "cache-control": "max-age=10", etag: '"x"' } }),
      50_000,
    );
    const without = evaluate(
      { url: "/a" },
      base({ headers: { "cache-control": "max-age=10" } }),
      50_000,
    );
    expect(withTag.outcome).toBe("REVALIDATE");
    expect(without.outcome).toBe("STALE");
  });

  it("MISS when nothing is stored", () => {
    expect(evaluate({ url: "/a" }, null, 0).outcome).toBe("MISS");
  });
});
