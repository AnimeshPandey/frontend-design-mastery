import type { Rng } from "../../../lib/rng.js";

export const CLASSES = [
  { name: "session tokens", perYear: 1_000_000, shelf: 1 / 365 },
  { name: "order history", perYear: 100_000, shelf: 3 },
  { name: "private messages", perYear: 100_000, shelf: 10 },
  { name: "health records", perYear: 10_000, shelf: 30 },
] as const;
export type DataClass = (typeof CLASSES)[number];

// Years until a quantum computer breaks today's key agreement: an assumption, drawn per scenario.
export function quantumYears(rng: Rng, n: number) {
  return Array.from({ length: n }, () => 8 + -Math.log(1 - rng.next()) * 12);
}

export const PLANS = [
  { how: "wait for defaults (edge in year 3, origin in year 8)", edge: 3, origin: 8, appLayer: false },
  { how: "hybrid key agreement at the CDN now", edge: 0, origin: 8, appLayer: false },
  { how: "plus post-quantum TLS to the origin in year 1", edge: 0, origin: 1, appLayer: false },
  { how: "plus app-layer hybrid encryption for messages and health records", edge: 0, origin: 1, appLayer: true },
] as const;
export type Plan = (typeof PLANS)[number];

export const ORIGIN_RECORDED = 0.2;

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

// Records sent on a classical hop while still secret at year q; edge traffic is always recordable.
export function exposed(c: DataClass, p: Plan, q: number) {
  if (p.appLayer && c.shelf >= 10) return 0;
  const from = Math.max(0, q - c.shelf);
  const edge = overlap(from, Infinity, 0, p.edge);
  const origin = overlap(from, Infinity, p.edge, p.origin) * ORIGIN_RECORDED;
  return c.perYear * (edge + origin);
}

export function harvest(qs: number[], p: Plan) {
  return CLASSES.map((c) => Math.round(qs.reduce((s, q) => s + exposed(c, p, q), 0) / qs.length));
}

export const KEM = { clientShare: 1184 + 32, serverShare: 1088 + 32 };
export const PQ_CERTS = 9_000;

export const TLS = [
  { how: "X25519 and ECDSA certificates", bytes: 0, slow: 0, resumed: 0 },
  { how: "hybrid X25519MLKEM768", bytes: KEM.clientShare + KEM.serverShare - 64, slow: 0.04, resumed: 0 },
  { how: "plus ML-DSA certificate chains", bytes: KEM.clientShare + KEM.serverShare - 64 + PQ_CERTS, slow: 0.19, resumed: 0 },
  { how: "plus connection reuse and session resumption", bytes: KEM.clientShare + KEM.serverShare - 64 + PQ_CERTS, slow: 0.19, resumed: 0.65 },
] as const;
export type Tls = (typeof TLS)[number];

// Resumed handshakes skip certificates but still carry the key shares.
export function handshakes(rng: Rng, n: number, t: Tls) {
  const extra: number[] = [];
  let bytes = 0;
  for (let i = 0; i < n; i++) {
    const base = 2 * (20 + -Math.log(1 - rng.next()) * 60);
    const resumed = rng.next() < t.resumed;
    const slow = resumed ? Math.min(t.slow, 0.04) : t.slow;
    extra.push(base * slow);
    bytes += resumed ? Math.min(t.bytes, KEM.clientShare + KEM.serverShare - 64) : t.bytes;
  }
  extra.sort((a, b) => a - b);
  return {
    kb: Math.round(bytes / n / 100) / 10,
    meanMs: Math.round((extra.reduce((s, x) => s + x, 0) / n) * 10) / 10,
    p95Ms: Math.round(extra[Math.floor(n * 0.95)]! * 10) / 10,
  };
}

export const b64 = (n: number) => Math.floor(n / 3) * 4 + (n % 3 === 0 ? 0 : (n % 3) + 1);
export const COOKIE_LIMIT = 4096;
const CLAIMS = 300;

export const TOKENS = [
  { how: "JWT signed with ES256", header: 27, sig: 64, quantumSafe: false },
  { how: "JWT signed with ML-DSA-44", header: 31, sig: 2420, quantumSafe: true },
  { how: "JWT signed with ML-DSA-65", header: 31, sig: 3309, quantumSafe: true },
  { how: "opaque session ID, session on the server", header: 0, sig: 0, quantumSafe: true },
  { how: "token with an HMAC-SHA256 tag", header: 27, sig: 32, quantumSafe: true },
] as const;
export type Token = (typeof TOKENS)[number];

export function tokenBytes(t: Token) {
  if (t.header === 0) return b64(32);
  return b64(t.header) + 1 + b64(CLAIMS) + 1 + b64(t.sig);
}

// Every same-site request carries the cookie; a value over the limit needs several cookies.
export function tokens(rng: Rng, pageLoads: number, t: Token, name = "session") {
  const value = tokenBytes(t);
  const cookies = Math.ceil((value + name.length + 3) / COOKIE_LIMIT);
  const header = value + cookies * (name.length + 3);
  let requests = 0;
  for (let i = 0; i < pageLoads; i++) requests += 20 + Math.floor(rng.next() * 100);
  return { bytes: value, cookies, gbPerMillion: Math.round(((requests * header) / pageLoads) * 1e6 / 1e8) / 10, quantumSafe: t.quantumSafe };
}

export function moscaAtRisk(classes: { name: string; shelf: number }[], migration: number, quantum: number) {
  return classes
    .map((c) => ({ name: c.name, gap: c.shelf + migration - quantum }))
    .filter((c) => c.gap > 0)
    .sort((a, b) => b.gap - a.gap || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export function chunkCookie(name: string, value: string, limit = COOKIE_LIMIT) {
  if (name.length + 1 + value.length <= limit) return [{ name, value }];
  const out: { name: string; value: string }[] = [];
  for (let at = 0; at < value.length; ) {
    const chunk = `${name}.${out.length}`;
    const room = limit - chunk.length - 1;
    if (room < 1) throw new Error(`cookie limit ${limit} is too small for ${chunk}`);
    out.push({ name: chunk, value: value.slice(at, at + room) });
    at += room;
  }
  return out;
}

export function joinCookies(jar: Record<string, string>, name: string) {
  if (name in jar) return jar[name];
  const parts: string[] = [];
  while (`${name}.${parts.length}` in jar) parts.push(jar[`${name}.${parts.length}`]!);
  if (parts.length === 0) return undefined;
  const stray = Object.keys(jar).some((k) => k.startsWith(`${name}.`) && Number(k.slice(name.length + 1)) >= parts.length);
  return stray ? undefined : parts.join("");
}
