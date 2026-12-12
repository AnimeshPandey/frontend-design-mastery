import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  deliverOnPagehide,
  errorStream,
  fingerprint,
  groupBy,
  normalizeMessage,
  pageEvents,
  weightedSample,
} from "./frontend-observability.js";

describe("fingerprinting", () => {
  it("strips ids, urls, hex and quoted values", () => {
    expect(normalizeMessage(`Request to https://x.io/o/42 failed with 503 for "abc" at 0xff`)).toBe(
      "Request to <url> failed with <n> for <str> at <hex>",
    );
  });

  it("ignores line and column, so a new build does not split an issue", () => {
    const a = { message: "boom 1", stack: ["f (app.1.js:10:2)", "g (app.1.js:20:4)"] };
    const b = { message: "boom 2", stack: ["f (app.2.js:99:7)", "g (app.3.js:1:1)"] };
    expect(fingerprint(a)).toBe(fingerprint(b));
  });

  it("property: any seeded stream of three causes groups into exactly three issues", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const errors = errorStream(mulberry32(seed), 500);
      expect(groupBy(errors, fingerprint).size).toBe(3);
      expect([...groupBy(errors, fingerprint).values()].reduce((a, b) => a + b, 0)).toBe(500);
    }
  });
});

describe("delivery and sampling", () => {
  it("keepalive transports never lose the final batch; plain fetch does", () => {
    expect(deliverOnPagehide(mulberry32(1), 1_000, "keepalive").lost).toBe(0);
    expect(deliverOnPagehide(mulberry32(1), 1_000, "fetch").lost).toBeGreaterThan(500);
  });

  it("property: the weighted estimate of a frequent event stays within 5% across seeds", () => {
    const events = pageEvents(mulberry32(2), 50_000);
    for (let seed = 1; seed <= 20; seed++) {
      const row = weightedSample(mulberry32(1_000 + seed), events, 0.1).rows.find((r) => r.type === "page_view")!;
      expect(Math.abs(row.estimate - row.truth) / row.truth).toBeLessThan(0.05);
    }
  });
});
