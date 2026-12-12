import type { Rng } from "../../../lib/rng.js";

const exp = (rng: Rng, mean: number) => -Math.log(1 - rng.next()) * mean;

export type Exposure = { malicious: boolean; cookies: boolean; visited: boolean };

// A user's extensions with access to every site; each ships a malicious update in a year with chance 1%.
export function users(rng: Rng, n: number): Exposure[] {
  return Array.from({ length: n }, () => {
    const broad = Math.floor(exp(rng, 1.5));
    let malicious = false;
    for (let i = 0; i < broad; i++) if (rng.next() < 0.01) malicious = true;
    const cookies = rng.next() < 0.25;
    const days = exp(rng, 4);
    const rate = 0.05 + rng.next() * 0.9;
    const visited = rng.next() < 1 - Math.pow(1 - rate, days);
    return { malicious, cookies: malicious && cookies, visited: malicious && visited };
  });
}

export const STORES = [
  { how: "access and refresh tokens in localStorage", id: "storage" },
  { how: "an HttpOnly session cookie", id: "cookie" },
  { how: "an HttpOnly cookie bound to the device", id: "bound" },
  { how: "plus a passkey step-up for email, recovery and payout changes", id: "stepup" },
] as const;
export type Store = (typeof STORES)[number];

// cookies: the extension exports cookies through its API, no visit needed; visited: it ran in an open tab.
export function exposure(e: Exposure, s: Store) {
  const read = s.id === "cookie" ? e.cookies || e.visited : e.visited;
  const offDevice = s.id === "storage" ? e.visited : s.id === "cookie" ? e.cookies : false;
  const takeover = s.id === "stepup" ? false : offDevice || e.visited;
  return { read, offDevice, takeover };
}

export function expose(es: Exposure[], s: Store) {
  let read = 0;
  let offDevice = 0;
  let takeover = 0;
  for (const e of es) {
    const x = exposure(e, s);
    if (x.read) read++;
    if (x.offDevice) offDevice++;
    if (x.takeover) takeover++;
  }
  return { read, offDevice, takeover };
}

export type ExtUser = { sites: number; ownUses: number; otherUses: number; granted: number; onGranted: number };

export function extUsers(rng: Rng, n: number): ExtUser[] {
  return Array.from({ length: n }, () => {
    const otherUses = Math.round(exp(rng, 10));
    return {
      sites: 20 + Math.round(exp(rng, 280)),
      ownUses: Math.round(exp(rng, 30)),
      otherUses,
      granted: 1 + Math.floor(rng.next() * 4),
      onGranted: Math.round(otherUses * (0.6 + 0.3 * rng.next())),
    };
  });
}

export const OWN_SITES = 2;

export const SHIP = [
  { how: "host access and content scripts on every site", install: 0.45, access: "all" },
  { how: "host access to your own domains only", install: 0.6, access: "own" },
  { how: "your domains plus activeTab: other tabs only after a click", install: 0.6, access: "click" },
  { how: "plus optional host access the user grants per site", install: 0.6, access: "granted" },
] as const;
export type Ship = (typeof SHIP)[number];

// install rates are assumptions; the warning at install is what moves them
export function ship(us: ExtUser[], s: Ship, visitors = 10_000) {
  let standing = 0;
  let clicks = 0;
  let blocked = 0;
  let tasks = 0;
  for (const u of us) {
    tasks += u.ownUses + u.otherUses;
    if (s.access === "all") standing += u.sites;
    else standing += OWN_SITES + (s.access === "granted" ? u.granted : 0);
    if (s.access === "own") blocked += u.otherUses;
    if (s.access === "click") clicks += u.otherUses;
    if (s.access === "granted") clicks += u.otherUses - u.onGranted;
  }
  return {
    installs: Math.round(visitors * s.install),
    standing: Math.round(standing / us.length),
    clicks: Math.round((clicks / us.length) * 10) / 10,
    blockedPct: Math.round((blocked / tasks) * 1000) / 10,
  };
}

export type Reach = { page: number; frame: number; script: number; own: number; sensitive: number };

const OWN_SCRIPTS = 6;
const OWN_WINDOW_DAYS = 3;

// Chances per user over a year; own: one of your third-party scripts is compromised while they visit.
export function reach(rng: Rng, n: number, us: ExtUser[]): Reach[] {
  return Array.from({ length: n }, (_, i) => {
    const sites = us[i % us.length]!.sites;
    const any = (p: number) => 1 - Math.pow(1 - p, sites);
    const daily = 0.1 + rng.next() * 0.8;
    return {
      page: any(0.0002),
      frame: any(0.0005),
      script: any(0.0001),
      own: (1 - Math.pow(1 - 0.01, OWN_SCRIPTS)) * (1 - Math.pow(1 - daily, OWN_WINDOW_DAYS)),
      sensitive: Math.round(exp(rng, 12)),
    };
  });
}

export const MESSAGES = [
  { how: "act on every window message", id: "any" },
  { how: "only messages where event.source === window", id: "source" },
  { how: "externally_connectable limited to your origins", id: "origins" },
  { how: "plus a confirm in the extension's own popup for sensitive actions", id: "confirm" },
] as const;
export type Message = (typeof MESSAGES)[number];

const either = (...ps: number[]) => 1 - ps.reduce((q, p) => q * (1 - p), 1);

export function triggered(r: Reach, m: Message) {
  if (m.id === "any") return either(r.page, r.frame, r.script);
  if (m.id === "source") return either(r.page, r.script);
  if (m.id === "origins") return r.own;
  return 0;
}

export function messages(rs: Reach[], m: Message) {
  const hit = rs.reduce((s, r) => s + triggered(r, m), 0);
  const prompts = m.id === "confirm" ? rs.reduce((s, r) => s + r.sensitive, 0) / rs.length : 0;
  return { hit: Math.round(hit), prompts: Math.round(prompts * 10) / 10 };
}

type Pattern = { all: true } | { all: false; scheme: string; host: string; port: string | undefined; path: string };

function parsePattern(p: string): Pattern {
  if (p === "<all_urls>") return { all: true };
  const m = /^(\*|https?|file):\/\/([^/]*)(\/.*)$/.exec(p);
  if (!m) throw new Error(`invalid pattern ${p}`);
  const [hostPart, port] = m[2]!.split(":");
  const host = hostPart!;
  const rest = host.startsWith("*.") ? host.slice(2) : host === "*" ? "" : host;
  if (rest.includes("*")) throw new Error(`invalid pattern ${p}`);
  return { all: false, scheme: m[1]!, host, port, path: m[3]! };
}

const hostCovers = (pattern: string, host: string) =>
  pattern === "*" || (pattern.startsWith("*.") ? host === pattern.slice(2) || host.endsWith(pattern.slice(1)) : pattern === host);

const glob = (g: string) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);

export function matchesPattern(pattern: string, url: string) {
  const p = parsePattern(pattern);
  const u = new URL(url);
  const scheme = u.protocol.slice(0, -1);
  if (p.all) return scheme === "http" || scheme === "https" || scheme === "file";
  if (p.scheme === "*" ? scheme !== "http" && scheme !== "https" : p.scheme !== scheme) return false;
  if (!hostCovers(p.host, u.hostname)) return false;
  if (p.port !== undefined && p.port !== "*" && p.port !== (u.port || (scheme === "https" ? "443" : "80"))) return false;
  return glob(p.path).test(u.pathname + u.search);
}

function covers(b: Pattern, a: Pattern) {
  if (b.all) return true;
  if (a.all) return false;
  const scheme = b.scheme === a.scheme || (b.scheme === "*" && (a.scheme === "http" || a.scheme === "https"));
  const host = a.host.startsWith("*.") ? b.host === "*" || (b.host.startsWith("*.") && hostCovers(b.host, a.host.slice(2))) : hostCovers(b.host, a.host);
  return scheme && host;
}

export function addedHostAccess(before: string[], after: string[]) {
  const held = before.map(parsePattern);
  const added: string[] = [];
  for (const raw of after) {
    const p = parsePattern(raw);
    if (held.some((b) => covers(b, p))) continue;
    held.push(p);
    added.push(raw);
  }
  return added;
}
