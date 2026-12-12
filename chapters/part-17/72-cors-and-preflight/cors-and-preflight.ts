import type { Rng } from "../../../lib/rng.js";

export type Call = { t: number; method: string; url: string; headers: string[]; contentType?: string };

const SAFELISTED = ["accept", "accept-language", "content-language", "content-type"];
const SIMPLE_TYPES = ["application/x-www-form-urlencoded", "multipart/form-data", "text/plain"];

export function isSimple(c: Call): boolean {
  return (
    ["GET", "HEAD", "POST"].includes(c.method) &&
    c.headers.every((h) => SAFELISTED.includes(h)) &&
    (c.contentType === undefined || SIMPLE_TYPES.includes(c.contentType))
  );
}

export function makeSession(rng: Rng, calls: number, seconds: number): Call[] {
  const out: Call[] = [];
  for (let i = 0; i < calls; i++) {
    const t = rng.int(0, seconds - 1);
    const r = rng.next();
    const id = rng.int(1, 150);
    if (r < 0.55) out.push({ t, method: "GET", url: `/api/items/${id}`, headers: ["authorization"] });
    else if (r < 0.8) out.push({ t, method: "GET", url: "/api/items?page=1", headers: ["authorization"] });
    else if (r < 0.92) out.push({ t, method: "POST", url: "/api/items", headers: ["authorization", "content-type"], contentType: "application/json" });
    else out.push({ t, method: "PATCH", url: `/api/items/${id}`, headers: ["authorization", "content-type"], contentType: "application/json" });
  }
  return out.sort((a, b) => a.t - b.t);
}

export function countRequests(calls: Call[], opts: { maxAge: number; sameOrigin: boolean }) {
  const cachedUntil = new Map<string, number>();
  let preflights = 0;
  for (const c of calls) {
    if (opts.sameOrigin || isSimple(c)) continue;
    if ((cachedUntil.get(c.url) ?? -1) >= c.t) continue;
    preflights++;
    cachedUntil.set(c.url, c.t + opts.maxAge);
  }
  return { preflights, requests: calls.length + preflights };
}

export const LEGIT = ["https://app.example.com", "https://admin.example.com"];
export const ATTACKER = [
  "https://evil.test",
  "https://example.com.evil.test",
  "https://evilexample.com",
  "https://app.example.com.evil.test",
  "http://app.example.com",
  "null",
];

export const POLICIES: Record<string, (origin: string) => boolean> = {
  "reflect any Origin": () => true,
  "suffix: endsWith(\"example.com\")": (o) => o.endsWith("example.com"),
  "unanchored regex /example\\.com/": (o) => /example\.com/.test(o),
  "exact allowlist": (o) => LEGIT.includes(o),
};

export function credentialedReads(allow: (origin: string) => boolean) {
  return { attacker: ATTACKER.filter(allow).length, legit: LEGIT.filter(allow).length };
}

export function sharedCache(rng: Rng, requests: number, ttl: number, varyOrigin: boolean) {
  const cache = new Map<string, { origin: string; until: number }>();
  let hits = 0;
  let blocked = 0;
  for (let t = 0; t < requests; t++) {
    const origin = LEGIT[rng.next() < 0.7 ? 0 : 1]!;
    const key = varyOrigin ? `/api/config|${origin}` : "/api/config";
    const entry = cache.get(key);
    if (entry && entry.until > t) {
      hits++;
      if (entry.origin !== origin) blocked++;
      continue;
    }
    cache.set(key, { origin, until: t + ttl });
  }
  return { hits, blocked };
}

export function createOriginMatcher(patterns: string[]) {
  const rules = patterns.map((p) => {
    const wild = p.includes("://*.");
    const u = new URL(wild ? p.replace("://*.", "://wildcard.") : p);
    return { protocol: u.protocol, port: u.port, host: wild ? u.hostname.slice("wildcard".length) : u.hostname, wild };
  });
  return (origin: string): string | null => {
    let u: URL;
    try {
      u = new URL(origin);
    } catch {
      return null;
    }
    if (u.pathname !== "/" || u.search || u.hash || u.username) return null;
    const ok = rules.some(
      (r) =>
        r.protocol === u.protocol &&
        r.port === u.port &&
        (r.wild ? u.hostname.endsWith(r.host) && u.hostname.length > r.host.length : u.hostname === r.host),
    );
    return ok ? origin : null;
  };
}

type Req = { url: string; headers: Record<string, string> };
type Res = { body: string; headers: Record<string, string> };

export function createVaryCache() {
  const lower = (h: Record<string, string>) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]));
  const store = new Map<string, { vary: string[]; values: (string | undefined)[]; res: Res }[]>();
  const select = (req: Req, vary: string[]) => vary.map((n) => lower(req.headers)[n]);
  return {
    put(req: Req, res: Res) {
      const vary = (lower(res.headers).vary ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
      const values = select(req, vary);
      const list = (store.get(req.url) ?? []).filter((e) => e.vary.join() !== vary.join() || e.values.join("\0") !== values.join("\0"));
      store.set(req.url, [...list, { vary, values, res }]);
    },
    match(req: Req): Res | undefined {
      return store
        .get(req.url)
        ?.find((e) => !e.vary.includes("*") && select(req, e.vary).every((v, i) => v === e.values[i]))?.res;
    },
  };
}
