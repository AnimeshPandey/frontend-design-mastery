import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { HOUR, IDENTIFY, LIMIT, WINDOW, events, hour, identify, limit, replays, skews, traffic, validity, type Hit, type Req } from "./recognizing-agent-traffic.js";

const req = (over: Partial<Req>): Req => ({ kind: "agent", at: 0, operator: 0, inBrowser: false, newPrefix: false, spoofsAgent: false, hostedBrowser: false, ...over });
const ev = [{ rotation: 10 * HOUR, cacheAge: 4 * HOUR, prefixAdded: 10 * HOUR }];

describe("recognizing agent traffic", () => {
  it("lets spoofed User-Agents and shared hosted browsers through, but never past a signature", () => {
    const rs = [req({ kind: "bot", spoofsAgent: true }), req({ kind: "bot", hostedBrowser: true }), req({ kind: "bot" })];
    expect(IDENTIFY.map((p) => identify(rs, ev, p).botsAsAgents)).toEqual([1, 1, 0, 0]);
  });

  it("misses a rotated key only until a cached directory is refreshed", () => {
    const rs = [req({ at: 12 * HOUR }), req({ at: 31 * HOUR }), req({ at: 9 * HOUR })];
    expect(IDENTIFY.map((p) => identify(rs, ev, p).agentsMissed)).toEqual([0, 0, 1, 0]);
    expect(identify([req({ at: 12 * HOUR, newPrefix: true }), req({ inBrowser: true })], ev, IDENTIFY[1]).agentsMissed).toBe(2);
  });

  it("refuses unsigned claims and caps one user of an agent", () => {
    const hs: Hit[] = [
      ...Array.from({ length: 600 }, () => ({ who: "runaway" as const, ip: 0, user: 0 })),
      { who: "agent", ip: 0, user: 1 },
      { who: "scraper", ip: 100, user: -1 },
    ];
    expect(limit(hs, LIMIT[0])).toEqual({ agentRejected: 6_000, runawayServed: 300, scraperServed: 1 });
    expect(limit(hs, LIMIT[3])).toMatchObject({ runawayServed: 500, scraperServed: 0 });
  });

  it("accepts a replay only inside the window and only without a nonce check", () => {
    expect(validity([0, -61, 301], [100, 400], WINDOW[1], 3_600)).toEqual({ rejected: 2, replayed: 1, captured: 2, nonces: 0 });
    expect(validity([0], [100], WINDOW[2], 3_600)).toMatchObject({ replayed: 0, nonces: 360 });
  });

  it("property: signatures never admit a bot, and a tighter window never admits more replays", () => {
    for (let seed = 0; seed < 5; seed++) {
      const rs = traffic(mulberry32(seed), 5_000);
      const e = events(mulberry32(seed + 1));
      const r = IDENTIFY.map((p) => identify(rs, e, p));
      expect(r[2]!.botsAsAgents + r[3]!.botsAsAgents).toBe(0);
      expect(r[3]!.agentsMissed).toBeLessThanOrEqual(r[2]!.agentsMissed);
      const sk = skews(mulberry32(seed + 2), 2_000);
      const rp = replays(mulberry32(seed + 3), 2_000);
      const v = WINDOW.map((w) => validity(sk, rp, w, 2_000));
      for (let i = 1; i < v.length; i++) {
        expect(v[i]!.replayed).toBeLessThanOrEqual(v[i - 1]!.replayed);
        expect(v[i]!.rejected).toBeGreaterThanOrEqual(v[i - 1]!.rejected);
      }
      const l = LIMIT.map((x) => limit(hour(mulberry32(seed + 4)), x));
      expect(l[2]!.scraperServed + l[3]!.scraperServed).toBe(0);
      expect(l[3]!.agentRejected).toBeLessThanOrEqual(l[2]!.agentRejected);
    }
  });
});
