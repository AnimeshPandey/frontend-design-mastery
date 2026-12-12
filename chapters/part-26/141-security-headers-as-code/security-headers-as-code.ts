import type { Rng } from "../../../lib/rng.js";

const exp = (rng: Rng, mean: number) => -Math.log(1 - rng.next()) * mean;

export const TYPES = ["html", "api", "static", "error or redirect"] as const;
export type RouteType = (typeof TYPES)[number];

export type Route = { type: RouteType; start: number; changes: { day: number; draw: number }[] };

export function routes(rng: Rng, n: number, changesPerYear: number): Route[] {
  const rs: Route[] = Array.from({ length: n }, () => {
    const r = rng.next();
    return { type: r < 0.62 ? "html" : r < 0.87 ? "api" : r < 0.95 ? "static" : "error or redirect", start: rng.next(), changes: [] };
  });
  for (let i = 0; i < changesPerYear; i++) rs[Math.floor(rng.next() * n)]!.changes.push({ day: Math.floor((i * 365) / changesPerYear), draw: rng.next() });
  return rs;
}

export const SOURCES = [
  { how: "hand-written in CDN rules, server config and handlers", cover: { html: 0.8, api: 0.6, static: 0.5, "error or redirect": 0.3 }, breaks: 0.05, scan: false },
  { how: "one shared server middleware", cover: { html: 1, api: 1, static: 0.4, "error or redirect": 0.5 }, breaks: 0.01, scan: false },
  { how: "one typed policy compiled into CDN and server config", cover: { html: 1, api: 1, static: 1, "error or redirect": 1 }, breaks: 0.005, scan: false },
  { how: "plus a daily scan of production responses against the policy", cover: { html: 1, api: 1, static: 1, "error or redirect": 1 }, breaks: 0.005, scan: true },
] as const;
export type Source = (typeof SOURCES)[number];

const AUDIT_DAY = 365;

// A gap stays open until the yearly audit, or one day with a production scan.
export function coverage(rs: Route[], s: Source) {
  let gapDays = 0;
  let openAtEnd = 0;
  for (const r of rs) {
    const close = (from: number) => (s.scan ? Math.min(from + 1, AUDIT_DAY) : AUDIT_DAY);
    let gapFrom = r.start < s.cover[r.type] ? Infinity : 0;
    for (const c of r.changes) if (c.draw < s.breaks && c.day < gapFrom) gapFrom = c.day;
    if (gapFrom === Infinity) continue;
    gapDays += close(gapFrom) - gapFrom;
    if (!s.scan) openAtEnd++;
  }
  return { gapDays, openAtEnd };
}

export const MISTAKES = ["directive typo", "unsafe-inline added", "missing on error pages", "cached nonce", "stripped by a proxy"] as const;
export type Mistake = (typeof MISTAKES)[number];

export function mistakes(rng: Rng, n: number) {
  const cut = [0.2, 0.4, 0.65, 0.8];
  return Array.from({ length: n }, () => {
    const r = rng.next();
    const i = cut.findIndex((c) => r < c);
    return { kind: MISTAKES[i === -1 ? 4 : i]!, eye: rng.next() < 0.3, day: Math.floor(rng.next() * 365) };
  });
}

export const CHECKS = [
  { how: "review by eye", before: [] as Mistake[], after: [] as Mistake[] },
  { how: "a typed policy with a linter", before: ["directive typo", "unsafe-inline added"] as Mistake[], after: [] as Mistake[] },
  { how: "plus a CI test that fetches every response type", before: ["directive typo", "unsafe-inline added", "missing on error pages"] as Mistake[], after: [] as Mistake[] },
  { how: "plus a production scan that fetches each page twice through the CDN", before: ["directive typo", "unsafe-inline added", "missing on error pages"] as Mistake[], after: ["cached nonce", "stripped by a proxy"] as Mistake[] },
] as const;
export type Check = (typeof CHECKS)[number];

// Mistakes nobody catches live until the yearly audit; the scan finds the rest the day after deploy.
export function checks(ms: { kind: Mistake; eye: boolean; day: number }[], c: Check) {
  let shipped = 0;
  let daysLive = 0;
  for (const m of ms) {
    if (c.before.includes(m.kind) || m.eye) continue;
    shipped++;
    daysLive += c.after.includes(m.kind) ? 1 : AUDIT_DAY - m.day;
  }
  return { shipped, daysLive };
}

export type Page = { views: number; rate: number };

// views a day; rate: share of a page's views that hit a legitimate script the new policy would block
export function pages(rng: Rng, n: number): Page[] {
  return Array.from({ length: n }, () => ({
    views: Math.round(5 + exp(rng, 1_500)),
    rate: rng.next() < 0.12 ? Math.min(0.3, exp(rng, 0.002)) : 0,
  }));
}

export const ROLLOUTS = [
  { how: "enforce on every page at once", observe: 0, quiet: 0, filter: false },
  { how: "report-only for 2 days, then enforce everywhere", observe: 2, quiet: 0, filter: false },
  { how: "report-only for 14 days, then enforce everywhere", observe: 14, quiet: 0, filter: false },
  { how: "report-only, filter extension noise, enforce each page after 7 quiet days", observe: 0, quiet: 7, filter: true },
] as const;
export type Rollout = (typeof ROLLOUTS)[number];

export const FIX_DAYS = 3;
export const NOISE = 0.03;

// Expected values: a violation seen in reports is fixed before that page enforces.
export function rollout(ps: Page[], r: Rollout) {
  let broken = 0;
  let reports = 0;
  let lastDay = 0;
  const noise = NOISE * (r.filter ? 0.05 : 1);
  for (const p of ps) {
    const v = p.views * p.rate;
    const window = r.quiet > 0 ? r.quiet : r.observe;
    const missed = Math.exp(-v * window);
    const day = r.quiet > 0 && v > 0 ? missed * r.quiet + (1 - missed) * (Math.min(1 / v, 90) + FIX_DAYS + r.quiet) : window;
    broken += missed * v * FIX_DAYS;
    reports += (v + p.views * noise) * day;
    lastDay = Math.max(lastDay, day);
  }
  return { broken: Math.round(broken), reports: Math.round(reports), days: Math.round(lastDay) };
}

const KEYWORDS = new Set(["self", "none", "unsafe-inline", "unsafe-eval", "strict-dynamic", "unsafe-hashes", "report-sample", "wasm-unsafe-eval"]);

const quote = (s: string) => {
  const bare = s.replace(/^'(.*)'$/, "$1");
  return KEYWORDS.has(bare) || /^(nonce|sha256|sha384|sha512)-/.test(bare) ? `'${bare}'` : s;
};

export function compileCsp(policy: Record<string, string[]>, known: string[]) {
  const names = Object.keys(policy).sort((a, b) => (a === "default-src" ? -1 : b === "default-src" ? 1 : a < b ? -1 : a > b ? 1 : 0));
  return names
    .map((name) => {
      if (!known.includes(name)) throw new Error(`unknown directive ${name}`);
      const sources = [...new Set(policy[name]!.map(quote))];
      if (sources.includes("'none'") && sources.length > 1) throw new Error(`'none' cannot be combined in ${name}`);
      return sources.length ? `${name} ${sources.join(" ")}` : name;
    })
    .join("; ");
}

function allowedBy(header: string, directive: string, source: string, self: string) {
  const dirs = new Map<string, string[]>();
  for (const part of header.split(";")) {
    const [name, ...srcs] = part.trim().split(/\s+/);
    if (name && !dirs.has(name)) dirs.set(name, srcs);
  }
  const list = dirs.get(directive) ?? (directive.endsWith("-src") ? dirs.get("default-src") : undefined);
  if (list === undefined) return true;
  return list.some((s) =>
    s === "'self'" ? source === self : s === "*" ? /^https?:/.test(source) : s.endsWith(":") ? source.startsWith(s) : s === source,
  );
}

export function allows(headers: string[], directive: string, source: string, self: string) {
  return headers.every((h) => allowedBy(h, directive, source, self));
}
