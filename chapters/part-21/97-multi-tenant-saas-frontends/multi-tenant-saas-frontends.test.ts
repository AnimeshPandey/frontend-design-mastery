import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ENTITLEMENTS, FEATURES, STRATEGIES, decide, run, sessions, tenants, theming, truth, type Session, type Tenant } from "./multi-tenant-saas-frontends.js";

const view = (tab: number, resource: number) => ({ tab, kind: "view" as const, resource, tenant: "" });
const write = (tab: number) => ({ tab, kind: "write" as const, resource: 0, tenant: "" });
const go = (tab: number, tenant: string) => ({ tab, kind: "switch" as const, resource: 0, tenant });

describe("multi-tenant SaaS front ends", () => {
  it("shows the previous tenant's cached rows when keys leave the tenant out", () => {
    const s: Session = { tenants: ["acme", "globex"], tabs: 1, actions: [view(0, 1), go(0, "globex"), view(0, 1), go(0, "acme"), view(0, 1)] };
    expect(run(s, STRATEGIES[0])).toMatchObject({ views: 3, leaks: 2, hits: 0 });
    expect(run(s, STRATEGIES[1])).toMatchObject({ leaks: 0, hits: 0 });
    expect(run(s, STRATEGIES[3])).toMatchObject({ leaks: 0, hits: 1, entries: 2 });
  });

  it("a tenant cookie shared by two tabs sends one tab's writes to the other tenant", () => {
    const s: Session = { tenants: ["acme", "globex"], tabs: 2, actions: [go(1, "globex"), write(0), view(0, 3), write(1)] };
    expect(run(s, STRATEGIES[2])).toMatchObject({ writes: 2, wrongWrites: 1, leaks: 1 });
    expect(run(s, STRATEGIES[3])).toMatchObject({ wrongWrites: 0, leaks: 0 });
  });

  it("decides features from overrides, trials, upgrades and grandfathered plans", () => {
    const legacy: Tenant = { plan: "team-2023", overrides: [] };
    expect(truth(legacy, "workflows", 0)).toBe(true);
    expect(decide(legacy, "workflows", 0, ENTITLEMENTS[0])).toBe(false);
    const t: Tenant = { plan: "team", overrides: [{ feature: "exports", allow: false }, { feature: "sso", allow: true, until: 1_000 }], trial: { plan: "business", until: 5_000 }, change: { at: 7_000, plan: "business" } };
    expect([truth(t, "exports", 0), truth(t, "sso", 500), truth(t, "workflows", 4_000), truth(t, "workflows", 6_000), truth(t, "workflows", 7_000)]).toEqual([false, true, true, false, true]);
    expect(decide(t, "workflows", 6_000, ENTITLEMENTS[1])).toBe(true);
  });

  it("a scheduled plan change is always one step up, grandfathered plans included", () => {
    const names = ["free", "team", "business", "enterprise"];
    const rank = (p: string) => names.indexOf(p === "team-2023" ? "team" : p);
    const changing = tenants(mulberry32(97), 2000).filter((t) => t.change);
    expect(changing.some((t) => t.plan === "team-2023")).toBe(true);
    for (const t of changing) expect(rank(t.change!.plan)).toBe(Math.min(3, rank(t.plan) + 1));
  });

  it("a build per tenant multiplies builds; an inlined theme never shows the default brand", () => {
    const v = { boot: 900, rtt: 100 };
    expect(theming("a build per tenant", 500, v)).toMatchObject({ builds: 500, cdnObjects: 6000 });
    expect(theming("theme fetched after the app starts", 500, v).wrongBrandMs).toBe(1_000);
    expect(theming("theme inlined in the HTML by the edge", 500, v)).toMatchObject({ builds: 1, wrongBrandMs: 0 });
  });

  it("property: the tenant in the URL and in every key never leaks or misroutes, and refreshed entitlements always match", () => {
    for (let seed = 0; seed < 20; seed++) {
      const rng = mulberry32(seed);
      for (const s of sessions(rng, 20)) {
        const scoped = run(s, STRATEGIES[3]);
        expect(scoped.leaks + scoped.wrongWrites).toBe(0);
        expect(scoped.hits).toBeGreaterThanOrEqual(run(s, STRATEGIES[1]).hits);
      }
      for (const t of tenants(rng, 20)) for (const f of FEATURES) for (const now of [0, 3_600_000, 30_000_000]) expect(decide(t, f, now, ENTITLEMENTS[2])).toBe(truth(t, f, now));
    }
  });
});
