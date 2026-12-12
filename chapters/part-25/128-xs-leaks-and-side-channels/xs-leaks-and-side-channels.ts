import type { Rng } from "../../../lib/rng.js";

export const TECHNIQUES = [
  { name: "error events", weight: 0.3, success: 0.99, kind: "subresource" },
  { name: "fetch timing", weight: 0.2, success: 0.75, kind: "subresource" },
  { name: "iframe frame count", weight: 0.2, success: 0.97, kind: "iframe" },
  { name: "window frame count", weight: 0.2, success: 0.97, kind: "window" },
  { name: "navigation timing", weight: 0.1, success: 0.65, kind: "navigation" },
] as const;
export type Kind = (typeof TECHNIQUES)[number]["kind"];

export type Probe = { technique: number; roll: number };

// Each attacker page asks one yes-or-no question about the victim's private data per probe.
export function probes(rng: Rng, n: number): Probe[] {
  return Array.from({ length: n }, () => {
    let r = rng.next();
    let technique = 0;
    while (r >= TECHNIQUES[technique]!.weight) r -= TECHNIQUES[technique++]!.weight;
    return { technique, roll: rng.next() };
  });
}

export type Legit = "partner embed" | "public image" | "payment popup" | "email link";

// A day of legitimate cross-site traffic: partners embed the app, mail clients load avatars, a payment provider's popup posts back, people follow links.
export function legit(rng: Rng, n: number): Legit[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return r < 0.15 ? "partner embed" : r < 0.55 ? "public image" : r < 0.6 ? "payment popup" : "email link";
  });
}

export const DEFENSES = [
  { how: "session cookie SameSite=None, no other checks", cookie: "none", isolation: "off", frames: false, coop: "unsafe-none", strictData: false },
  { how: "session cookie SameSite=Lax", cookie: "lax", isolation: "off", frames: false, coop: "unsafe-none", strictData: false },
  { how: "Fetch Metadata isolation on every endpoint", cookie: "none", isolation: "all", frames: false, coop: "unsafe-none", strictData: false },
  { how: "isolation with public paths exempt, frame-ancestors for partners, COOP same-origin", cookie: "none", isolation: "exempt", frames: true, coop: "same-origin", strictData: false },
  { how: "the same with COOP same-origin-allow-popups", cookie: "none", isolation: "exempt", frames: true, coop: "same-origin-allow-popups", strictData: false },
  { how: "plus a SameSite=Strict cookie on data APIs and pages that render no private data", cookie: "none", isolation: "exempt", frames: true, coop: "same-origin-allow-popups", strictData: true },
] as const;
export type Defense = (typeof DEFENSES)[number];

export function blocks(d: Defense, kind: Kind): boolean {
  if (d.strictData) return true;
  if (kind === "subresource") return d.cookie === "lax" || d.isolation !== "off";
  if (kind === "iframe") return d.cookie === "lax" || d.frames;
  if (kind === "window") return d.coop !== "unsafe-none";
  return false;
}

export function breaks(d: Defense, l: Legit): boolean {
  if (l === "partner embed") return d.cookie === "lax";
  if (l === "public image") return d.isolation === "all";
  if (l === "payment popup") return d.coop === "same-origin";
  return false;
}

export function defend(ps: Probe[], ls: Legit[], d: Defense) {
  const byTechnique = TECHNIQUES.map(() => 0);
  let leaked = 0;
  for (const p of ps) {
    const t = TECHNIQUES[p.technique]!;
    if (blocks(d, t.kind) || p.roll >= t.success) continue;
    leaked++;
    byTechnique[p.technique]!++;
  }
  const broken = ls.filter((l) => breaks(d, l)).length;
  return { leaked: (leaked / ps.length) * 1_000, byTechnique, broken };
}

export type Victim = { dwell: number; code: number[]; order: number[][] };

// Victims stay on the attacker's page for an exponential time with a 90 s mean; the secret is a 6-digit code in their mailbox.
export function victims(rng: Rng, n: number): Victim[] {
  return Array.from({ length: n }, () => {
    const dwell = -Math.log(1 - rng.next()) * 90;
    const code = Array.from({ length: 6 }, () => rng.int(0, 9));
    const order = code.map(() => shuffle(rng, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
    return { dwell, code, order };
  });
}

function shuffle(rng: Rng, xs: number[]) {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
}

export const SEARCH = [
  { how: "results answer 200 and no results 404, read with error events", ms: 40, parallel: 6, error: 0.01, repeats: 3 },
  { how: "the same status, but one frame per result, read by frame counting", ms: 300, parallel: 1, error: 0.03, repeats: 3 },
  { how: "the same status, size and frames, so only timing differs", ms: 150, parallel: 1, error: 0.35, repeats: 15 },
  { how: "search needs a same-site request (Fetch Metadata) and a POST", ms: 0, parallel: 1, error: 0, repeats: 0 },
] as const;
export type Search = { ms: number; parallel: number; error: number; repeats: number };

// The attacker searches "code: 4" and so on digit by digit, taking a majority over repeats and the first "yes" per position.
export function extract(v: Victim, s: Search, rng: Rng) {
  if (s.repeats === 0) return { done: false, correct: false, seconds: 0 };
  let probesSent = 0;
  const found: number[] = [];
  for (let pos = 0; pos < 6; pos++) {
    let digit = -1;
    for (let pass = 0; pass < 2 && digit < 0; pass++) {
      for (const d of v.order[pos]!) {
        let yes = 0;
        for (let r = 0; r < s.repeats; r++) {
          probesSent++;
          const truth = d === v.code[pos];
          if ((rng.next() < s.error) !== truth) yes++;
        }
        if (yes * 2 > s.repeats) {
          digit = d;
          break;
        }
      }
    }
    if (digit < 0) return { done: false, correct: false, seconds: (probesSent * s.ms) / s.parallel / 1_000 };
    found.push(digit);
  }
  const seconds = (probesSent * s.ms) / s.parallel / 1_000;
  return { done: seconds <= v.dwell, correct: found.every((d, i) => d === v.code[i]), seconds };
}

export function search(vs: Victim[], s: Search, rng: Rng) {
  let stolen = 0;
  let wrong = 0;
  const times: number[] = [];
  for (const v of vs) {
    const r = extract(v, s, rng);
    if (r.done && r.correct) stolen++;
    if (r.done && !r.correct) wrong++;
    if (r.seconds > 0) times.push(r.seconds);
  }
  times.sort((a, b) => a - b);
  return { stolen, wrong, medianSeconds: times.length ? times[Math.floor(times.length / 2)]! : 0 };
}

export type Endpoint = { sensitive: boolean; legitCross: boolean; rare: boolean; probed: boolean; seenRare: boolean; mislabelled: boolean };

// 400 endpoints: 60% return user data; some get legitimate cross-site traffic, some of it monthly; attackers probe a few during report-only.
export function endpoints(rng: Rng, n: number): Endpoint[] {
  return Array.from({ length: n }, () => {
    const sensitive = rng.next() < 0.6;
    const legitCross = rng.next() < (sensitive ? 0.05 : 0.25);
    return { sensitive, legitCross, rare: rng.next() < 0.3, probed: sensitive && rng.next() < 0.04, seenRare: rng.next() < 14 / 30, mislabelled: rng.next() < 0.05 };
  });
}

export const ROLLOUT = [
  { how: "enforce on every endpoint at once", mode: "enforce" },
  { how: "report-only for 14 days, then exempt every endpoint that reported cross-site requests", mode: "learn" },
  { how: "report-only, then exempt by route inventory: public routes fully, partner APIs for CORS only", mode: "inventory" },
  { how: "report-only forever", mode: "never" },
] as const;
export type Rollout = (typeof ROLLOUT)[number];

export const DAYS_TO_NOTICE = { frequent: 2, rare: 20 };

export function rollout(es: Endpoint[], r: Rollout) {
  let brokenDays = 0;
  let exposed = 0;
  for (const e of es) {
    const days = e.rare ? DAYS_TO_NOTICE.rare : DAYS_TO_NOTICE.frequent;
    if (r.mode === "never") {
      if (e.sensitive) exposed++;
    } else if (r.mode === "enforce") {
      if (e.legitCross) brokenDays += days;
    } else if (r.mode === "learn") {
      const reported = (e.legitCross && (!e.rare || e.seenRare)) || e.probed;
      if (e.legitCross && !reported) brokenDays += days;
      if (reported && e.sensitive) exposed++;
    } else if (e.legitCross && e.mislabelled) {
      brokenDays += days;
    }
  }
  return { brokenDays, exposed };
}

export type FetchRequest = { site?: string; method: string; mode: string; dest: string; path: string; origin?: string };
export type IsolationPolicy = { publicPaths: string[]; corsOrigins: string[]; framePaths: string[] };

const under = (path: string, prefixes: string[]) => {
  const p = path.split("?")[0]!;
  return prefixes.some((x) => p === x || p.startsWith(`${x}/`));
};

export function isolationPolicy(req: FetchRequest, policy: IsolationPolicy): { allow: boolean; reason: string } {
  if (!req.site) return { allow: true, reason: "no metadata" };
  if (req.site !== "cross-site") return { allow: true, reason: "same site" };
  if (under(req.path, policy.publicPaths)) return { allow: true, reason: "public path" };
  if (req.mode === "cors" && req.origin && policy.corsOrigins.includes(req.origin)) return { allow: true, reason: "cors allowlist" };
  if (req.mode === "navigate" && req.method === "GET") {
    if (req.dest === "iframe" || req.dest === "frame") {
      if (under(req.path, policy.framePaths)) return { allow: true, reason: "embeddable path" };
    } else if (req.dest !== "object" && req.dest !== "embed") return { allow: true, reason: "navigation" };
  }
  return { allow: false, reason: "cross-site" };
}

export type ObservedResponse = { status: number; frames: number; redirected: boolean; framable: boolean };

export function leakChannels(responses: ObservedResponse[]): string[] {
  const differs = (f: (r: ObservedResponse) => unknown) => new Set(responses.map(f)).size > 1;
  const out: string[] = [];
  if (differs((r) => r.status >= 200 && r.status < 300)) out.push("error events");
  if (differs((r) => r.frames)) out.push("frame counting");
  if (differs((r) => r.redirected)) out.push("redirects");
  if (differs((r) => r.framable)) out.push("framing");
  return out;
}
