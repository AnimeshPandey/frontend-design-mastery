import type { Rng } from "../../../lib/rng.js";

export const STRATEGIES = [
  { name: "tenant in a cookie, cache keys without tenant", cookie: true, keyed: false, clear: false },
  { name: "tenant in a cookie, clear caches on switch", cookie: true, keyed: false, clear: true },
  { name: "tenant in a cookie, tenant in cache keys", cookie: true, keyed: true, clear: false },
  { name: "tenant in the URL, tenant in cache keys", cookie: false, keyed: true, clear: false },
] as const;
export type Strategy = (typeof STRATEGIES)[number];

export type Action = { tab: number; kind: "view" | "write" | "switch"; resource: number; tenant: string };
export type Session = { tenants: string[]; tabs: number; actions: Action[] };

export function sessions(rng: Rng, n: number, length = 40): Session[] {
  return Array.from({ length: n }, () => {
    const tenants = Array.from({ length: rng.int(2, 4) }, (_, i) => `t${rng.int(0, 999)}x${i}`);
    const tabs = rng.next() < 0.3 ? 2 : 1;
    const actions = Array.from({ length }, (): Action => {
      const r = rng.next();
      const tab = rng.int(0, tabs - 1);
      if (r < 0.7) return { tab, kind: "view", resource: rng.int(0, 11), tenant: "" };
      if (r < 0.8) return { tab, kind: "write", resource: rng.int(0, 11), tenant: "" };
      return { tab, kind: "switch", resource: 0, tenant: tenants[rng.int(0, tenants.length - 1)]! };
    });
    return { tenants, tabs, actions };
  });
}

export type SwitchResult = { views: number; leaks: number; writes: number; wrongWrites: number; hits: number; entries: number };

export function run(s: Session, st: Strategy): SwitchResult {
  const tabs = Array.from({ length: s.tabs }, (_, i) => ({ tenant: s.tenants[i % s.tenants.length]!, cache: new Map<string, string>() }));
  let cookie = tabs[tabs.length - 1]!.tenant;
  const r: SwitchResult = { views: 0, leaks: 0, writes: 0, wrongWrites: 0, hits: 0, entries: 0 };
  for (const a of s.actions) {
    const tab = tabs[a.tab]!;
    if (a.kind === "switch") {
      tab.tenant = a.tenant;
      if (st.cookie) cookie = a.tenant;
      if (st.clear) tab.cache.clear();
      continue;
    }
    const served = st.cookie ? cookie : tab.tenant;
    if (a.kind === "write") {
      r.writes++;
      if (served !== tab.tenant) r.wrongWrites++;
      continue;
    }
    r.views++;
    const key = st.keyed ? `${tab.tenant}/${a.resource}` : `${a.resource}`;
    const cached = tab.cache.get(key);
    if ((cached !== undefined && cached !== tab.tenant) || served !== tab.tenant) r.leaks++;
    if (cached === tab.tenant) r.hits++;
    tab.cache.set(key, served);
  }
  r.entries = tabs.reduce((n, t) => n + t.cache.size, 0);
  return r;
}

export const FEATURES = ["projects", "comments", "exports", "dashboards", "api", "sso", "audit-log", "custom-roles", "sandbox", "webhooks", "scim", "data-residency", "advanced-reports", "workflows", "ai-assistant", "approvals", "ip-allowlist", "retention", "white-label", "premium-support"] as const;
export type Plan = { features: string[]; limits: Record<string, number> };
export const PLANS: Record<string, Plan> = {
  free: { features: FEATURES.slice(0, 4), limits: { projects: 3 } },
  team: { features: FEATURES.slice(0, 9), limits: { projects: 20 } },
  business: { features: FEATURES.slice(0, 15), limits: { projects: 200 } },
  enterprise: { features: [...FEATURES], limits: {} },
};
export const LEGACY: Record<string, { base: string; extra: string[] }> = { "team-2023": { base: "team", extra: ["workflows", "approvals"] } };

export type Override = { feature: string; allow: boolean; until?: number };
export type Tenant = { plan: string; overrides: Override[]; trial?: { plan: string; until: number }; change?: { at: number; plan: string } };

export function tenants(rng: Rng, n: number): Tenant[] {
  const names = ["free", "team", "business", "enterprise"];
  return Array.from({ length: n }, () => {
    const t: Tenant = { plan: rng.next() < 0.1 ? "team-2023" : names[rng.int(0, 3)]!, overrides: [] };
    if (rng.next() < 0.15) t.overrides.push({ feature: FEATURES[rng.int(9, 19)]!, allow: true });
    if (rng.next() < 0.05) t.overrides.push({ feature: FEATURES[rng.int(4, 8)]!, allow: false });
    if (rng.next() < 0.08 && t.plan !== "enterprise") t.trial = { plan: "business", until: rng.int(1, 8) * 3_600_000 };
    if (rng.next() < 0.1) t.change = { at: rng.int(1, 8) * 3_600_000, plan: names[Math.min(3, names.indexOf(LEGACY[t.plan]?.base ?? t.plan) + 1)]! };
    return t;
  });
}

function planFeatures(plan: string): string[] {
  const legacy = LEGACY[plan];
  return legacy ? [...PLANS[legacy.base]!.features, ...legacy.extra] : (PLANS[plan]?.features ?? []);
}

export function truth(t: Tenant, feature: string, now: number): boolean {
  const plan = t.change && now >= t.change.at ? t.change.plan : t.plan;
  const o = t.overrides.find((x) => x.feature === feature && (x.until === undefined || now < x.until));
  if (o) return o.allow;
  if (t.trial && now < t.trial.until && planFeatures(t.trial.plan).includes(feature)) return true;
  return planFeatures(plan).includes(feature);
}

export const ENTITLEMENTS = ["plan matrix shipped in the bundle", "entitlements from the server at sign-in", "server entitlements, refreshed when they change"] as const;
export type Entitlements = (typeof ENTITLEMENTS)[number];

export function decide(t: Tenant, feature: string, now: number, how: Entitlements): boolean {
  if (how === "plan matrix shipped in the bundle") return (PLANS[t.plan]?.features ?? PLANS[LEGACY[t.plan]?.base ?? "free"]!.features).includes(feature);
  if (how === "entitlements from the server at sign-in") return truth(t, feature, 0);
  return truth(t, feature, now);
}

export const THEMES = ["a build per tenant", "theme fetched after the app starts", "theme inlined in the HTML by the edge"] as const;
export type Theming = (typeof THEMES)[number];
export const BUNDLE_KB = 850;
export const THEME_KB = 24;
export const CHUNKS = 12;

export type Visit = { boot: number; rtt: number };
export function visits(rng: Rng, n: number): Visit[] {
  return Array.from({ length: n }, () => ({ boot: rng.int(400, 1_600), rtt: rng.int(40, 300) }));
}

export function theming(how: Theming, tenantCount: number, v: Visit): { builds: number; cdnObjects: number; wrongBrandMs: number; switchKb: number } {
  if (how === "a build per tenant") return { builds: tenantCount, cdnObjects: tenantCount * CHUNKS, wrongBrandMs: 0, switchKb: BUNDLE_KB };
  if (how === "theme fetched after the app starts") return { builds: 1, cdnObjects: CHUNKS + tenantCount, wrongBrandMs: v.boot + v.rtt, switchKb: THEME_KB };
  return { builds: 1, cdnObjects: CHUNKS + tenantCount, wrongBrandMs: 0, switchKb: THEME_KB };
}

export function unscopedKeys(log: { tenant: string; key: unknown[] }[], global: string[]): string[] {
  const has = (v: unknown, tenant: string): boolean =>
    typeof v === "string" ? v === tenant : Array.isArray(v) ? v.some((x) => has(x, tenant)) : v !== null && typeof v === "object" ? Object.values(v).some((x) => has(x, tenant)) : false;
  const out = new Set<string>();
  for (const { tenant, key } of log) if (!global.includes(String(key[0])) && !has(key, tenant)) out.add(JSON.stringify(key));
  return [...out];
}

type PlanDef = { features: string[]; limits?: Record<string, number>; extends?: string };
type Account = { plan: string; overrides?: Override[]; trial?: { plan: string; until: number }; usage?: Record<string, number> };
type Reason = "override" | "plan" | "trial" | "limit" | "not in plan";

export function entitled(plans: Record<string, PlanDef>, t: Account, feature: string, now: number): { allowed: boolean; reason: Reason } {
  const o = (t.overrides ?? []).filter((x) => x.feature === feature && (x.until === undefined || now < x.until)).at(-1);
  if (o) return { allowed: o.allow, reason: "override" };
  const grant = (name: string, seen: Set<string>): { has: boolean; limit: number } => {
    const p = plans[name];
    if (!p || seen.has(name)) return { has: false, limit: Infinity };
    seen.add(name);
    const parent = p.extends ? grant(p.extends, seen) : { has: false, limit: Infinity };
    return { has: p.features.includes(feature) || parent.has, limit: p.limits?.[feature] ?? parent.limit };
  };
  const used = t.usage?.[feature] ?? 0;
  const base = grant(t.plan, new Set());
  if (base.has && used < base.limit) return { allowed: true, reason: "plan" };
  const trial = t.trial && now < t.trial.until ? grant(t.trial.plan, new Set()) : undefined;
  if (trial?.has && used < trial.limit) return { allowed: true, reason: "trial" };
  return { allowed: false, reason: base.has || trial?.has ? "limit" : "not in plan" };
}
