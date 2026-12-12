import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { FALLBACK, LIMIT, NOISY, STREAM, fallback, inIncident, limit, requests, stream, streams, traffic } from "./the-model-gateway.js";

describe("the model gateway", () => {
  it("refuses at the provider only when nothing in the gateway limits first", () => {
    const calls = [
      { t: 0, tenant: NOISY, tokens: 3_600_000 },
      { t: 0, tenant: 1, tokens: 1_000 },
    ];
    expect(limit(calls, LIMIT[0])).toMatchObject({ normalRejected: 1, provider429: 1 });
    expect(limit(calls, LIMIT[3])).toMatchObject({ normalRejected: 0, noisyRejected: 1, provider429: 0 });
  });

  it("fails over only outside the primary when it is configured to", () => {
    const rs = [{ t: 20_100, seed: 0 }];
    const fail = { next: () => 0 } as unknown as ReturnType<typeof mulberry32>;
    expect(inIncident(20_100)).toBe(true);
    expect(fallback(fail, rs, FALLBACK[0])).toMatchObject({ failed: 1, wasted: 1, second: 0 });
    expect(fallback(fail, rs, FALLBACK[1])).toMatchObject({ failed: 1, wasted: 4, second: 0 });
  });

  it("shows the first token at the end, after 8 KB, or at once", () => {
    const ss = [{ first: 1, tokens: 600, leaves: 1, midway: 0 }];
    expect(STREAM.map((m) => stream(ss, m).median)).toEqual([11, 1 + 8_192 / 30 / 60, 1, 1]);
  });

  it("property: per-tenant buckets never refuse more of other tenants, fallbacks never fail more, flushing is never slower", () => {
    for (let seed = 0; seed < 3; seed++) {
      const calls = traffic(mulberry32(seed));
      const [none, , , tenant] = LIMIT.map((l) => limit(calls, l));
      expect(tenant!.normalRejected).toBeLessThanOrEqual(none!.normalRejected);
      expect(tenant!.provider429).toBe(0);
      const rs = requests(mulberry32(seed + 1), 2_000);
      const [plain, , fb, breaker] = FALLBACK.map((f) => fallback(mulberry32(seed + 2), rs, f));
      expect(fb!.failed).toBeLessThanOrEqual(plain!.failed);
      expect(breaker!.wasted).toBeLessThanOrEqual(fb!.wasted);
      const ss = streams(mulberry32(seed + 3), 500);
      const [whole, buffered, flushed, cancel] = STREAM.map((m) => stream(ss, m));
      expect(flushed!.median).toBeLessThanOrEqual(buffered!.median);
      expect(buffered!.median).toBeLessThanOrEqual(whole!.median);
      expect(cancel!.afterPerRequest).toBe(0);
    }
  });
});
