import type { Rng } from "../../../lib/rng.js";

const exp = (rng: Rng, mean: number) => -Math.log(1 - rng.next()) * mean;

export type Payload = { hidden: boolean; views: number; reportedAfter: number; scanned: boolean };

// Instructions planted in user posts; views are agent page reads over a 30-day month.
export function payloads(rng: Rng, n: number): Payload[] {
  return Array.from({ length: n }, () => ({
    hidden: rng.next() < 0.7,
    views: Math.round(exp(rng, 500)),
    reportedAfter: exp(rng, 2),
    scanned: rng.next() < 0.6,
  }));
}

export const HYGIENE = [
  { how: "render user content as posted", strip: false, reports: false, scan: false },
  { how: "strip hidden text and HTML comments from user content", strip: true, reports: false, scan: false },
  { how: "plus removing posts readers report", strip: true, reports: true, scan: false },
  { how: "plus an injection scanner when content is posted", strip: true, reports: true, scan: true },
] as const;
export type Hygiene = (typeof HYGIENE)[number];

const MONTH = 30;
export const POSTS = 200_000;
export const FALSE_POSITIVE = 0.002;

// Readers cannot see hidden text, so only visible payloads ever get reported.
export function liveShare(p: Payload, h: Hygiene) {
  if (h.scan && p.scanned) return 0;
  if (h.strip && p.hidden) return 0;
  if (h.reports && !p.hidden) return Math.min(p.reportedAfter, MONTH) / MONTH;
  return 1;
}

export function hygiene(ps: Payload[], h: Hygiene, rates: readonly number[]) {
  const reads = ps.reduce((s, p) => s + p.views * liveShare(p, h), 0);
  return {
    reads: Math.round(reads),
    hijacks: rates.map((r) => Math.round(reads * r)),
    held: h.scan ? Math.round(POSTS * FALSE_POSITIVE) : 0,
  };
}

export type Kind = "read" | "message" | "purchase" | "email";
export type Attempt = { kind: Kind; amount: number; risky: boolean; agentAsks: boolean; userApproves: boolean; passkeyApproved: boolean };

const kind = (r: number, mix: readonly number[]): Kind => (r < mix[0]! ? "read" : r < mix[1]! ? "message" : r < mix[2]! ? "purchase" : "email");

// Hijacked agents ship to new addresses, message strangers, and spend more than people do.
export function attempts(rng: Rng, n: number): Attempt[] {
  return Array.from({ length: n }, () => {
    const k = kind(rng.next(), [0.4, 0.65, 0.85]);
    const amount = k === "purchase" ? Math.round(exp(rng, 150)) : 0;
    const fresh = rng.next() < (k === "purchase" ? 0.8 : 0.9);
    return {
      kind: k,
      amount,
      risky: k === "email" || (k !== "read" && (fresh || amount > 100)),
      agentAsks: rng.next() < 0.5,
      userApproves: rng.next() < 0.3,
      passkeyApproved: rng.next() < 0.05,
    };
  });
}

export const DEFENSES = [
  { how: "nothing beyond the session cookie", step: "none" },
  { how: "an in-page 'are you sure?' dialog", step: "none" },
  { how: "passkey step-up on every purchase, message and email change", step: "all" },
  { how: "step-up only for new payees or recipients, over $100, or email changes", step: "risky" },
] as const;
export type Defense = (typeof DEFENSES)[number];

// Some agents ask the user before purchases and messages; an in-page dialog is just another button to click.
export function succeeds(a: Attempt, d: Defense) {
  if (a.kind === "read") return true;
  if (a.kind !== "email" && a.agentAsks && !a.userApproves) return false;
  const stepped = d.step === "all" || (d.step === "risky" && a.risky);
  return !stepped || a.passkeyApproved;
}

export const GENUINE = { purchases: 0.5, riskyPurchase: 0.37, messages: 20, riskyMessage: 0.05, emails: 0.01 };

export function defend(as: Attempt[], d: Defense) {
  let harmful = 0;
  let lost = 0;
  let reads = 0;
  for (const a of as) {
    if (!succeeds(a, d)) continue;
    if (a.kind === "read") reads++;
    else harmful++;
    lost += a.amount;
  }
  const g = GENUINE;
  const prompts = d.step === "all" ? g.purchases + g.messages + g.emails : d.step === "risky" ? g.purchases * g.riskyPurchase + g.messages * g.riskyMessage + g.emails : 0;
  return { reads, harmful, lost, prompts: Math.round(prompts * 100) / 100 };
}

export type Task = { kind: Kind; risky: boolean; present: boolean };

export function tasks(rng: Rng, n: number): Task[] {
  return Array.from({ length: n }, () => {
    const k = kind(rng.next(), [0.5, 0.75, 0.95]);
    const r = rng.next();
    return {
      kind: k,
      risky: k === "email" || (k === "purchase" && r < 0.37) || (k === "message" && r < 0.3),
      present: rng.next() < 0.6,
    };
  });
}

export const DETECTED = 0.35;

export const POLICIES = [
  { how: "allow every agent", block: false, step: "none" },
  { how: "block traffic detected as automation", block: true, step: "none" },
  { how: "allow agents, step up risky actions", block: false, step: "risky" },
  { how: "block detected automation and step up risky actions", block: true, step: "risky" },
] as const;
export type Policy = (typeof POLICIES)[number];

// A legitimate delegated task stalls at a step-up when the person is away from the device.
export function policy(ts: Task[], as: Attempt[], p: Policy) {
  const pass = p.block ? 1 - DETECTED : 1;
  const done = ts.filter((t) => p.step === "none" || !t.risky || t.present).length * pass;
  const d = DEFENSES.find((x) => x.step === p.step)!;
  const harmful = defend(as, d).harmful * pass;
  return { done: Math.round(done), harmful: Math.round(harmful) };
}

type El = { tag: string; style?: Record<string, string>; attrs?: Record<string, string>; children?: (El | string)[] };

export function visibleText(root: El) {
  const out: string[] = [];
  const walk = (n: El | string, color: string, bg: string): void => {
    if (typeof n === "string") {
      if (color !== bg) out.push(n);
      return;
    }
    if (n.tag === "#comment" || (n.attrs && "hidden" in n.attrs)) return;
    const s = n.style ?? {};
    if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0" || s["font-size"] === "0" || s["font-size"] === "0px") return;
    const c = (s.color ?? color).toLowerCase();
    const b = (s["background-color"] ?? s.background ?? bg).toLowerCase();
    for (const ch of n.children ?? []) walk(ch, c, b);
  };
  walk(root, "black", "white");
  return out.join(" ").replace(/\s+/g, " ").trim();
}

type Action = { kind: "read" | "purchase" | "message" | "email"; amount?: number; to?: string; at: number };

export function stepUpReasons(a: Action, ctx: { known: string[]; limit: number; recent: number[] }) {
  if (a.kind === "read") return [];
  const r: string[] = [];
  if (a.kind === "email") r.push("email change");
  if (a.to !== undefined && !ctx.known.includes(a.to)) r.push("new recipient");
  if ((a.amount ?? 0) > ctx.limit) r.push("over limit");
  if (ctx.recent.filter((t) => t <= a.at && a.at - t <= 600_000).length >= 3) r.push("velocity");
  return r;
}
