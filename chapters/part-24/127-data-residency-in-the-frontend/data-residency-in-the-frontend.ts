import type { Rng } from "../../../lib/rng.js";

export const TOOLS = [
  { name: "product analytics", eu: true, personal: 0.2 },
  { name: "error tracking", eu: true, personal: 0.3 },
  { name: "session replay", eu: false, personal: 0.8 },
  { name: "performance monitoring", eu: true, personal: 0.1 },
  { name: "feature flags", eu: true, personal: 1 },
  { name: "support chat", eu: false, personal: 0.05 },
] as const;

export type View = { rolls: number[]; scrubMiss: number; collectorMiss: number };

// Each page view from an EU tenant sends one event to each of six tools; the chance an event carries personal data
// (an email, a name, an id in a URL, typed text) is per tool; browser scrubbing misses 5%, a first-party collector 1%.
export function views(rng: Rng, n: number): View[] {
  return Array.from({ length: n }, () => ({ rolls: TOOLS.map(() => rng.next()), scrubMiss: rng.next(), collectorMiss: rng.next() }));
}

export const TELEMETRY = [
  { how: "every tool on its default US region", euRegion: false, scrub: false, collector: false },
  { how: "the EU region of every tool that has one", euRegion: true, scrub: false, collector: false },
  { how: "plus scrubbing and masking in the browser before sending", euRegion: true, scrub: true, collector: false },
  { how: "plus a first-party EU collector that replaces personal data with tokens", euRegion: true, scrub: false, collector: true },
] as const;
export type Telemetry = (typeof TELEMETRY)[number];

export function telemetry(vs: View[], p: Telemetry) {
  let outside = 0;
  let errors = 0;
  let debuggable = 0;
  for (const v of vs) {
    TOOLS.forEach((t, i) => {
      const personal = v.rolls[i]! < t.personal;
      if (t.name === "error tracking") {
        errors++;
        if (!personal || p.collector || !p.scrub) debuggable++;
      }
      if (!personal || (p.euRegion && t.eu)) return;
      if (p.scrub && v.scrubMiss >= 0.05) return;
      if (p.collector && v.collectorMiss >= 0.01) return;
      outside++;
    });
  }
  return { outside: (outside / vs.length) * 1_000, debuggable: (debuggable / errors) * 100 };
}

export type Request = { abroad: boolean; cacheable: boolean };

// EU tenants' users: 12% work from outside the EU on a given day; 40% of personal responses could be cached per user.
export function requests(rng: Rng, n: number): Request[] {
  return Array.from({ length: n }, () => ({ abroad: rng.next() < 0.12, cacheable: rng.next() < 0.4 }));
}

export const EDGE = [
  { how: "nearest data centre terminates TLS, caches and runs edge code", regionalApi: false, regionalAssets: false, cachePersonal: true },
  { how: "nearest data centre, but personal responses never cached", regionalApi: false, regionalAssets: false, cachePersonal: false },
  { how: "TLS, cache and edge code only in EU data centres, for every host", regionalApi: true, regionalAssets: true, cachePersonal: true },
  { how: "EU-only processing for API hosts; static assets from the global edge", regionalApi: true, regionalAssets: false, cachePersonal: true },
] as const;
export type Edge = (typeof EDGE)[number];

export const MS = { near: 25, eu: 140 };

export function edge(rs: Request[], p: Edge) {
  let decrypted = 0;
  let stored = 0;
  let abroad = 0;
  let ms = 0;
  for (const r of rs) {
    if (!r.abroad) continue;
    abroad++;
    const cachedNear = !p.regionalApi && p.cachePersonal && r.cacheable;
    ms += cachedNear ? MS.near : MS.eu;
    if (p.regionalApi) continue;
    decrypted++;
    if (cachedNear) stored++;
  }
  return { decrypted, stored, apiMs: ms / abroad, assetMs: p.regionalAssets ? MS.eu : MS.near };
}

export type SignIn = { generic: boolean; wrongPick: boolean; forgets: boolean; givesUp: boolean };

// 40% of sign-ins start on the generic app.example.com page; 6% of people asked to pick a region pick wrong;
// 3% do not know their workspace name; a quarter of people who fail once contact support.
export function signIns(rng: Rng, n: number): SignIn[] {
  return Array.from({ length: n }, () => ({ generic: rng.next() < 0.4, wrongPick: rng.next() < 0.06, forgets: rng.next() < 0.03, givesUp: rng.next() < 0.25 }));
}

export const ROUTING = [
  { how: "one global sign-in page that looks up every email", mode: "global" },
  { how: "the generic page asks people to choose a region", mode: "choose" },
  { how: "regional links everywhere; the generic page asks for the workspace and redirects", mode: "workspace" },
  { how: "the same, and a forgotten workspace is found by sending the email to each region", mode: "fanout" },
] as const;
export type Routing = (typeof ROUTING)[number];

export function routing(ss: SignIn[], p: Routing) {
  let outside = 0;
  let failed = 0;
  let tickets = 0;
  for (const s of ss) {
    let fail = false;
    if (p.mode === "global") outside++;
    if (p.mode === "choose" && s.generic && s.wrongPick) fail = true;
    if ((p.mode === "workspace" || p.mode === "fanout") && s.generic && s.forgets) {
      if (p.mode === "workspace") fail = true;
      else outside++;
    }
    if (fail) {
      failed++;
      if (s.givesUp) tickets++;
    }
  }
  return { outside, failed, tickets };
}

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const ID = /^(\d{3,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

function redactString(s: string, queryKeys: string[]) {
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      u.pathname = u.pathname.split("/").map((seg) => (ID.test(seg) ? ":id" : seg)).join("/");
      for (const k of [...u.searchParams.keys()]) if (queryKeys.includes(k.toLowerCase())) u.searchParams.set(k, "[redacted]");
      return u.toString().replace(EMAIL, "[email]");
    } catch {
      return s.replace(EMAIL, "[email]");
    }
  }
  return s.replace(EMAIL, "[email]");
}

export function redactEvent(event: unknown, rules: { dropKeys: string[]; queryKeys: string[] }): unknown {
  const drop = rules.dropKeys.map((k) => k.toLowerCase());
  const seen = new WeakSet<object>();
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return redactString(v, rules.queryKeys);
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[circular]";
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (!drop.includes(k.toLowerCase())) out[k] = walk(x);
    return out;
  };
  return walk(event);
}

export function checkResidency(requests: { url: string; personal: boolean }[], policy: { region: string; hosts: Record<string, string> }) {
  const regionOf = (host: string) => {
    if (policy.hosts[host] !== undefined) return policy.hosts[host];
    let best: string | undefined;
    let len = -1;
    for (const [pattern, region] of Object.entries(policy.hosts)) {
      if (!pattern.startsWith("*.")) continue;
      const suffix = pattern.slice(1);
      if (host.endsWith(suffix) && suffix.length > len) {
        best = region;
        len = suffix.length;
      }
    }
    return best;
  };
  const out: { url: string; reason: string }[] = [];
  for (const r of requests) {
    const region = regionOf(new URL(r.url).hostname);
    if (region === undefined) out.push({ url: r.url, reason: "unknown host" });
    else if (r.personal && region !== policy.region) out.push({ url: r.url, reason: `personal data to ${region}` });
  }
  return out;
}
