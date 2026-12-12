import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { EDGE, MS, ROUTING, TELEMETRY, TOOLS, edge, requests, routing, signIns, telemetry, views } from "./data-residency-in-the-frontend.js";

describe("data residency in the frontend", () => {
  it("sends personal data out only from tools without an EU region once regions are set", () => {
    const allPersonal = { rolls: TOOLS.map(() => 0), scrubMiss: 0.5, collectorMiss: 0.5 };
    expect(TELEMETRY.map((p) => telemetry([allPersonal], p).outside)).toEqual([6_000, 2_000, 0, 0]);
    const missed = { rolls: TOOLS.map(() => 0), scrubMiss: 0.01, collectorMiss: 0.001 };
    expect(TELEMETRY.map((p) => telemetry([missed], p).outside)).toEqual([6_000, 2_000, 2_000, 2_000]);
    expect(telemetry([allPersonal], TELEMETRY[2]).debuggable).toBe(0);
    expect(telemetry([allPersonal], TELEMETRY[3]).debuggable).toBe(100);
  });

  it("decrypts abroad traffic outside the EU unless processing is regional", () => {
    const rs = [{ abroad: true, cacheable: true }, { abroad: true, cacheable: false }, { abroad: false, cacheable: true }];
    expect(EDGE.map((p) => edge(rs, p))).toEqual([
      { decrypted: 2, stored: 1, apiMs: (MS.near + MS.eu) / 2, assetMs: MS.near },
      { decrypted: 2, stored: 0, apiMs: MS.eu, assetMs: MS.near },
      { decrypted: 0, stored: 0, apiMs: MS.eu, assetMs: MS.eu },
      { decrypted: 0, stored: 0, apiMs: MS.eu, assetMs: MS.near },
    ]);
  });

  it("trades emails sent outside the region against failed sign-ins", () => {
    const ss = [{ generic: true, wrongPick: true, forgets: true, givesUp: true }, { generic: false, wrongPick: true, forgets: true, givesUp: true }];
    expect(ROUTING.map((p) => routing(ss, p))).toEqual([
      { outside: 2, failed: 0, tickets: 0 },
      { outside: 0, failed: 1, tickets: 1 },
      { outside: 0, failed: 1, tickets: 1 },
      { outside: 1, failed: 0, tickets: 0 },
    ]);
  });

  it("property: each control never sends more out, and regional processing never decrypts abroad", () => {
    for (let seed = 0; seed < 5; seed++) {
      const vs = views(mulberry32(seed), 2_000);
      const te = TELEMETRY.map((p) => telemetry(vs, p));
      expect(te[1]!.outside).toBeLessThanOrEqual(te[0]!.outside);
      expect(te[2]!.outside).toBeLessThanOrEqual(te[1]!.outside);
      expect(te[3]!.outside).toBeLessThanOrEqual(te[1]!.outside);
      const ed = EDGE.map((p) => edge(requests(mulberry32(seed + 1), 2_000), p));
      expect(ed[2]!.decrypted + ed[3]!.decrypted).toBe(0);
      const ro = ROUTING.map((p) => routing(signIns(mulberry32(seed + 2), 2_000), p));
      expect(ro[3]!.outside).toBeLessThan(ro[0]!.outside);
      expect(ro[3]!.failed).toBe(0);
    }
  });
});
