import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { MESSAGES, SHIP, STORES, expose, exposure, extUsers, messages, reach, ship, triggered, users } from "./browser-extensions.js";

describe("browser extensions", () => {
  it("lets the cookies API export a session without a visit, and a tab ride it with one", () => {
    const exported = { malicious: true, cookies: true, visited: false };
    expect(STORES.map((s) => exposure(exported, s))).toEqual([
      { read: false, offDevice: false, takeover: false },
      { read: true, offDevice: true, takeover: true },
      { read: false, offDevice: false, takeover: false },
      { read: false, offDevice: false, takeover: false },
    ]);
    const inTab = { malicious: true, cookies: false, visited: true };
    expect(STORES.map((s) => exposure(inTab, s))).toEqual([
      { read: true, offDevice: true, takeover: true },
      { read: true, offDevice: false, takeover: true },
      { read: true, offDevice: false, takeover: true },
      { read: true, offDevice: false, takeover: false },
    ]);
  });

  it("trades standing access against clicks and tasks the extension cannot do", () => {
    const u = { sites: 100, ownUses: 30, otherUses: 10, granted: 2, onGranted: 6 };
    expect(SHIP.map((s) => ship([u], s))).toEqual([
      { installs: 4500, standing: 100, clicks: 0, blockedPct: 0 },
      { installs: 6000, standing: 2, clicks: 0, blockedPct: 25 },
      { installs: 6000, standing: 2, clicks: 10, blockedPct: 0 },
      { installs: 6000, standing: 4, clicks: 4, blockedPct: 0 },
    ]);
  });

  it("lets event.source drop framed attackers but not scripts on the page", () => {
    const r = { page: 0.5, frame: 0.5, script: 0, own: 0.1, sensitive: 3 };
    expect(MESSAGES.map((m) => triggered(r, m))).toEqual([0.75, 0.5, 0.1, 0]);
    expect(messages([r], MESSAGES[3])).toEqual({ hit: 0, prompts: 3 });
  });

  it("property: device binding stops off-device use, step-up stops takeover, and narrower message rules never trigger more", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const es = users(mulberry32(seed), 5_000);
      const x = STORES.map((s) => expose(es, s));
      expect(x[2]!.offDevice).toBe(0);
      expect(x[3]!.takeover).toBe(0);
      expect(x[1]!.takeover).toBeGreaterThanOrEqual(x[0]!.takeover);
      expect(x[3]!.read).toBe(x[0]!.read);
      const us = extUsers(mulberry32(seed), 500);
      for (const r of reach(mulberry32(seed + 50), 500, us)) {
        const t = MESSAGES.map((m) => triggered(r, m));
        expect(t[0]).toBeGreaterThanOrEqual(t[1]!);
        expect(t[3]).toBe(0);
      }
      const sh = SHIP.map((s) => ship(us, s));
      expect(sh[0]!.standing).toBeGreaterThan(sh[3]!.standing);
      expect(sh[3]!.clicks).toBeLessThanOrEqual(sh[2]!.clicks);
    }
  });
});
