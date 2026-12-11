import { describe, expect, it } from "vitest";

describe("Challenge 1 — cache keys that can cross tenants", () => {
  it("flags keys that leave out the tenant that used them, once each, in first-seen order", async () => {
    // @ts-expect-error challenge
    const { unscopedKeys } = await import("./multi-tenant-saas-frontends.js");
    const log = [
      { tenant: "acme", key: ["projects", "acme", { page: 1 }] },
      { tenant: "acme", key: ["issues", { status: "open" }] },
      { tenant: "globex", key: ["projects", "globex", { page: 1 }] },
      { tenant: "acme", key: ["members", { org: { id: "acme" } }] },
      { tenant: "globex", key: ["issues", { status: "open" }] },
      { tenant: "acme", key: ["me"] },
      { tenant: "globex", key: ["plans", "free"] },
      { tenant: "acme", key: ["search", "globex"] },
    ];
    expect(unscopedKeys(log, ["me", "plans"])).toEqual(['["issues",{"status":"open"}]', '["search","globex"]']);
  });

  it("matches whole tenant ids, not substrings or numbers that look alike", async () => {
    // @ts-expect-error challenge
    const { unscopedKeys } = await import("./multi-tenant-saas-frontends.js");
    const log = [
      { tenant: "t1", key: ["projects", "t10"] },
      { tenant: "t10", key: ["projects", "t10"] },
      { tenant: "42", key: ["invoices", 42] },
      { tenant: "t1", key: ["docs", ["t1", "draft"]] },
    ];
    expect(unscopedKeys(log, [])).toEqual(['["projects","t10"]', '["invoices",42]']);
  });
});

describe("Challenge 2 — entitlements with overrides, trials, inherited plans and limits", () => {
  const plans = {
    free: { features: ["projects", "comments"], limits: { projects: 3 } },
    team: { features: ["projects", "comments", "exports", "sso"], limits: { projects: 20 } },
    "team-2023": { extends: "team", features: ["workflows"], limits: { projects: 50 } },
    business: { extends: "team", features: ["workflows", "audit-log"], limits: { projects: 200 } },
  };

  it("lets an active override decide, and ignores an expired one", async () => {
    // @ts-expect-error challenge
    const { entitled } = await import("./multi-tenant-saas-frontends.js");
    const t = { plan: "team", overrides: [{ feature: "exports", allow: false }, { feature: "audit-log", allow: true, until: 1_000 }] };
    expect(entitled(plans, t, "exports", 0)).toEqual({ allowed: false, reason: "override" });
    expect(entitled(plans, t, "audit-log", 999)).toEqual({ allowed: true, reason: "override" });
    expect(entitled(plans, t, "audit-log", 1_000)).toEqual({ allowed: false, reason: "not in plan" });
  });

  it("follows inherited plans and lets a child plan raise a limit", async () => {
    // @ts-expect-error challenge
    const { entitled } = await import("./multi-tenant-saas-frontends.js");
    expect(entitled(plans, { plan: "team-2023" }, "sso", 0)).toEqual({ allowed: true, reason: "plan" });
    expect(entitled(plans, { plan: "team-2023", usage: { projects: 30 } }, "projects", 0)).toEqual({ allowed: true, reason: "plan" });
    expect(entitled(plans, { plan: "team", usage: { projects: 20 } }, "projects", 0)).toEqual({ allowed: false, reason: "limit" });
    expect(entitled(plans, { plan: "unknown" }, "projects", 0)).toEqual({ allowed: false, reason: "not in plan" });
  });

  it("says when only an active trial allows a feature or lifts a limit", async () => {
    // @ts-expect-error challenge
    const { entitled } = await import("./multi-tenant-saas-frontends.js");
    const t = { plan: "free", trial: { plan: "business", until: 5_000 }, usage: { projects: 3 } };
    expect(entitled(plans, t, "audit-log", 4_999)).toEqual({ allowed: true, reason: "trial" });
    expect(entitled(plans, t, "projects", 4_999)).toEqual({ allowed: true, reason: "trial" });
    expect(entitled(plans, t, "comments", 4_999)).toEqual({ allowed: true, reason: "plan" });
    expect(entitled(plans, t, "projects", 5_000)).toEqual({ allowed: false, reason: "limit" });
    expect(entitled(plans, t, "audit-log", 5_000)).toEqual({ allowed: false, reason: "not in plan" });
  });
});
