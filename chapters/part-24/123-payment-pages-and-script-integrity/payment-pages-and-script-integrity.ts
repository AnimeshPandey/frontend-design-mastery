import type { Rng } from "../../../lib/rng.js";

export const SCRIPTS = 20;
export const CHECKOUTS = 100;

export type Attack = { days: number; firstParty: boolean; newHost: boolean; overlay: boolean; found: number };
export type Page = { attacks: Attack[]; updates: number; repin: number };

// Per checkout page and year: each of 20 third-party scripts is compromised with chance 0.4% and updated in 80% of months;
// the merchant's own files are altered with chance 2%. An attack runs 1-30 days (first party 1-90) unless found;
// half load or send to a new host; a fifth draw a fake card form; a weekly check finds a page change in 0-7 days.
export function pages(rng: Rng, n: number): Page[] {
  return Array.from({ length: n }, () => {
    const attacks: Attack[] = [];
    for (let s = 0; s < SCRIPTS; s++) {
      if (rng.next() < 0.004) attacks.push({ days: 1 + 29 * rng.next(), firstParty: false, newHost: rng.next() < 0.5, overlay: rng.next() < 0.2, found: 7 * rng.next() });
    }
    if (rng.next() < 0.02) attacks.push({ days: 1 + 89 * rng.next(), firstParty: true, newHost: rng.next() < 0.5, overlay: rng.next() < 0.2, found: 7 * rng.next() });
    let updates = 0;
    for (let s = 0; s < SCRIPTS; s++) for (let m = 0; m < 12; m++) if (rng.next() < 0.8) updates++;
    return { attacks, updates, repin: 3 * rng.next() };
  });
}

export const PROTECT = [
  { how: "20 scripts load from vendors' URLs, nothing checked", csp: false, sri: false, hosted: false },
  { how: "a CSP allowlist of script and connect hosts", csp: true, sri: false, hosted: false },
  { how: "plus SRI hashes enforced by Integrity-Policy, and a weekly change check", csp: true, sri: true, hosted: false },
  { how: "card fields in the provider's iframe; only its script on the page; weekly check", csp: true, sri: false, hosted: true },
] as const;
export type Protect = (typeof PROTECT)[number];

export function protect(ps: Page[], p: Protect) {
  let skimDays = 0;
  let broken = 0;
  for (const page of ps) {
    for (const a of page.attacks) {
      let days = a.days;
      if (p.csp && a.newHost) days = 0;
      if (p.sri && !a.firstParty) days = 0;
      if (p.hosted && !a.firstParty) days = 0;
      if (p.hosted && a.firstParty && !a.overlay) days = 0;
      if ((p.sri || p.hosted) && a.firstParty) days = Math.min(days, a.found);
      skimDays += days;
    }
    if (p.sri) broken += page.updates * page.repin;
  }
  const per = (x: number) => (x / ps.length) * 1_000;
  return { skimDays: per(skimDays), cards: per(skimDays * CHECKOUTS), broken: broken / ps.length, scripts: p.hosted ? 1 : SCRIPTS };
}

export type Incident = { cloaked: boolean; reports: boolean; scanPhase: number; reportDelay: number; days: number };

// 60% of skimmers hide from scanners in data centres; 90% trigger a CSP or integrity violation in real browsers,
// reported within the hour; each would run 1-90 days if nobody noticed.
export function incidents(rng: Rng, n: number): Incident[] {
  return Array.from({ length: n }, () => ({ cloaked: rng.next() < 0.6, reports: rng.next() < 0.9, scanPhase: rng.next(), reportDelay: rng.next() / 24, days: 1 + 89 * rng.next() }));
}

export const DETECT = [
  { how: "a scanner fetches the page every week from a data centre", scan: 7, reports: false },
  { how: "the same scan every day", scan: 1, reports: false },
  { how: "violation reports from customers' browsers (report-to)", scan: 0, reports: true },
  { how: "daily scan plus browser reports", scan: 1, reports: true },
] as const;
export type Detect = (typeof DETECT)[number];

export function detect(is: Incident[], p: Detect) {
  let missed = 0;
  let withinDay = 0;
  let skimDays = 0;
  for (const i of is) {
    let at = Infinity;
    if (p.scan && !i.cloaked) at = p.scan * i.scanPhase;
    if (p.reports && i.reports) at = Math.min(at, i.reportDelay);
    if (at >= i.days) missed++;
    if (at <= 1 && at < i.days) withinDay++;
    skimDays += Math.min(at, i.days);
  }
  return { missed, withinDay, skimDays: skimDays / is.length };
}

export type Merchant = { unknown: { rate: number; needed: boolean; roll: number }[]; skimmer: boolean };

// 25 scripts, 5 missing from the inventory; each loads 0.01-1,000 times a day (log-uniform) and 20% are needed to pay;
// 8% of merchants already have a skimmer on the page, which reports like any other script.
export function merchants(rng: Rng, n: number): Merchant[] {
  return Array.from({ length: n }, () => ({
    unknown: Array.from({ length: 5 }, () => ({ rate: 10 ** (-2 + 5 * rng.next()), needed: rng.next() < 0.2, roll: rng.next() })),
    skimmer: rng.next() < 0.08,
  }));
}

export const ROLLOUT = [
  { how: "enforce the inventory at once", learn: 0, review: false, enforce: true },
  { how: "report-only for 14 days, then allow everything reported", learn: 14, review: false, enforce: true },
  { how: "report-only for 14 days, review each script before allowing it", learn: 14, review: true, enforce: true },
  { how: "report-only and never enforce", learn: 365, review: false, enforce: false },
] as const;
export type Rollout = (typeof ROLLOUT)[number];

// A blocked script that is needed breaks checkouts for 3 days until someone adds it.
export function rollout(ms: Merchant[], p: Rollout) {
  let broken = 0;
  let skimmers = 0;
  for (const m of ms) {
    for (const u of m.unknown) {
      const seen = u.roll < 1 - Math.exp(-u.rate * p.learn);
      if (p.enforce && u.needed && !seen) broken += Math.min(u.rate, CHECKOUTS) * 3;
    }
    if (m.skimmer && (!p.enforce || (p.learn > 0 && !p.review))) skimmers++;
  }
  return { broken: broken / ms.length, unprotected: p.learn, skimmers };
}

import { createHash } from "node:crypto";

const SRI_ALGORITHMS = ["sha256", "sha384", "sha512"] as const;

export function checkIntegrity(bytes: string | Uint8Array, integrity: string): "match" | "mismatch" | "no metadata" {
  const valid = integrity
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const [alg, value = ""] = token.split("?")[0]!.split(/-(.*)/s) as [string, string?];
      return { rank: SRI_ALGORITHMS.indexOf(alg as (typeof SRI_ALGORITHMS)[number]), alg, value };
    })
    .filter((m) => m.rank >= 0);
  if (!valid.length) return "no metadata";
  const strongest = Math.max(...valid.map((m) => m.rank));
  const actual = createHash(SRI_ALGORITHMS[strongest]!).update(bytes).digest("base64");
  return valid.some((m) => m.rank === strongest && m.value === actual) ? "match" : "mismatch";
}

type Snapshot = { headers: Record<string, string>; scripts: { src?: string; integrity?: string; inline?: string }[] };
type Alert = { kind: "header" | "script" | "inline"; id: string; change: string };

const WATCHED = ["content-security-policy", "content-security-policy-report-only", "integrity-policy", "integrity-policy-report-only", "reporting-endpoints"];

function normalHeaders(h: Record<string, string>) {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(h)) {
    const name = k.toLowerCase();
    if (!WATCHED.includes(name)) continue;
    const value = name.startsWith("content-security-policy")
      ? v.split(";").map((d) => d.trim().split(/\s+/).filter(Boolean)).filter((d) => d.length).map(([dir, ...src]) => [dir!.toLowerCase(), ...src.sort()].join(" ")).sort().join("; ")
      : v.trim().replace(/\s+/g, " ");
    out.set(name, value);
  }
  return out;
}

function count<T>(xs: T[]) {
  const m = new Map<T, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return m;
}

export function detectChanges(baseline: Snapshot, observed: Snapshot): Alert[] {
  const alerts: Alert[] = [];
  const hb = normalHeaders(baseline.headers);
  const ho = normalHeaders(observed.headers);
  for (const name of new Set([...hb.keys(), ...ho.keys()])) {
    if (!ho.has(name)) alerts.push({ kind: "header", id: name, change: "removed" });
    else if (!hb.has(name)) alerts.push({ kind: "header", id: name, change: "added" });
    else if (hb.get(name) !== ho.get(name)) alerts.push({ kind: "header", id: name, change: "changed" });
  }
  const ext = (s: Snapshot) => new Map(s.scripts.filter((x) => x.src !== undefined).map((x) => [x.src!, x.integrity ?? ""]));
  const eb = ext(baseline);
  const eo = ext(observed);
  for (const src of new Set([...eb.keys(), ...eo.keys()])) {
    if (!eo.has(src)) alerts.push({ kind: "script", id: src, change: "removed" });
    else if (!eb.has(src)) alerts.push({ kind: "script", id: src, change: "added" });
    else if (eb.get(src) !== eo.get(src)) alerts.push({ kind: "script", id: src, change: "integrity changed" });
  }
  const inline = (s: Snapshot) => count(s.scripts.filter((x) => x.inline !== undefined).map((x) => `sha256-${createHash("sha256").update(x.inline!.trim()).digest("base64")}`));
  const ib = inline(baseline);
  const io = inline(observed);
  for (const id of new Set([...ib.keys(), ...io.keys()])) {
    const d = (io.get(id) ?? 0) - (ib.get(id) ?? 0);
    if (d > 0) alerts.push({ kind: "inline", id, change: "added" });
    if (d < 0) alerts.push({ kind: "inline", id, change: "removed" });
  }
  return alerts.sort((a, b) => (a.kind + " " + a.id < b.kind + " " + b.id ? -1 : a.kind + " " + a.id > b.kind + " " + b.id ? 1 : 0));
}
