import type { Rng } from "../../../lib/rng.js";

export type Category = "necessary" | "analytics" | "personalization" | "marketing";
export type Script = { name: string; category: Category; cookies: string[] };

export const SCRIPTS: Script[] = [
  { name: "app bundle", category: "necessary", cookies: ["session"] },
  { name: "consent manager", category: "necessary", cookies: ["consent"] },
  { name: "error monitoring", category: "necessary", cookies: [] },
  { name: "analytics", category: "analytics", cookies: ["an_id", "an_session"] },
  { name: "session replay", category: "analytics", cookies: ["replay_id"] },
  { name: "A/B testing", category: "personalization", cookies: ["ab_bucket"] },
  { name: "recommendations", category: "personalization", cookies: ["reco_id"] },
  { name: "ad pixel", category: "marketing", cookies: ["ad_click"] },
  { name: "retargeting tag", category: "marketing", cookies: ["rt_uid"] },
  { name: "affiliate tracker", category: "marketing", cookies: ["aff_ref"] },
];

export type Choice = Set<Category>;

export function choose(rng: Rng): Choice {
  const r = rng.next();
  if (r < 0.45) return new Set(["necessary", "analytics", "personalization", "marketing"]);
  if (r < 0.8) return new Set(["necessary"]);
  if (r < 0.9) return new Set(["necessary", "analytics"]);
  return new Set(["necessary"]);
}

export type LoadPolicy = "everything on page load" | "only marketing waits for consent" | "consent-gated loader, default deny";

export function visit(choice: Choice, policy: LoadPolicy) {
  const early = (s: Script) =>
    s.category === "necessary" || policy === "everything on page load" || (policy === "only marketing waits for consent" && s.category !== "marketing");
  const ran = SCRIPTS.filter((s) => early(s) || choice.has(s.category));
  const beforeChoice = SCRIPTS.filter((s) => early(s) && s.category !== "necessary").length;
  const refusedRan = ran.filter((s) => !choice.has(s.category)).length;
  const cookiesWithoutConsent = SCRIPTS.filter((s) => early(s) && s.category !== "necessary").flatMap((s) => s.cookies).length;
  return { beforeChoice, refusedRan, cookiesWithoutConsent };
}

export type Frame = { name: string; origin: string; category: Category; listensForConsent: boolean };

export const FRAMES: Frame[] = [
  { name: "checkout payment", origin: "https://pay.example-psp.test", category: "necessary", listensForConsent: false },
  { name: "help chat", origin: "https://chat.vendor.test", category: "necessary", listensForConsent: true },
  { name: "product video", origin: "https://video.vendor.test", category: "marketing", listensForConsent: false },
  { name: "store map", origin: "https://maps.vendor.test", category: "personalization", listensForConsent: true },
  { name: "reviews widget", origin: "https://reviews.vendor.test", category: "marketing", listensForConsent: true },
  { name: "share buttons", origin: "https://social.vendor.test", category: "marketing", listensForConsent: false },
];

export type FramePolicy = "consent cookie on the top page only" | "consent sent to frames by postMessage" | "click-to-load placeholder until consent";

export function frames(choice: Choice, policy: FramePolicy) {
  let informed = 0;
  let trackingWithoutConsent = 0;
  for (const f of FRAMES) {
    if (f.category === "necessary") continue;
    const allowed = choice.has(f.category);
    if (policy === "click-to-load placeholder until consent") {
      informed++;
      continue;
    }
    const knows = policy === "consent sent to frames by postMessage" && f.listensForConsent;
    if (knows) informed++;
    if (!allowed && !knows) trackingWithoutConsent++;
  }
  return { informed, trackingWithoutConsent };
}

export function campaign(rng: Rng, visits: number) {
  return Array.from({ length: visits }, () => choose(rng));
}

export function createConsentLoader(opts: { scripts: Script[]; load: (name: string) => void; gpc: boolean }) {
  const granted = new Set<Category>(["necessary"]);
  const loaded = new Set<string>();
  const run = () => {
    const now: string[] = [];
    for (const s of opts.scripts) {
      if (loaded.has(s.name) || !granted.has(s.category)) continue;
      loaded.add(s.name);
      opts.load(s.name);
      if (s.category !== "necessary") now.push(s.name);
    }
    return now;
  };
  run();
  return {
    setConsent(categories: Category[]) {
      for (const c of categories) if (!(opts.gpc && c === "marketing")) granted.add(c);
      return run();
    },
    withdraw(category: Category) {
      granted.delete(category);
      const scripts = opts.scripts.filter((s) => s.category === category);
      return { deleteCookies: scripts.flatMap((s) => s.cookies), reloadRequired: scripts.some((s) => loaded.has(s.name)) };
    },
  };
}

export function auditStorage(input: {
  cookies: { name: string; maxAgeDays: number }[];
  declared: Record<string, Category>;
  limits: Record<Category, number>;
  consent: Category[];
}) {
  const findings: { name: string; problem: string }[] = [];
  for (const c of input.cookies) {
    const category = input.declared[c.name];
    if (!category) {
      findings.push({ name: c.name, problem: "undeclared" });
      continue;
    }
    if (c.maxAgeDays > input.limits[category]) findings.push({ name: c.name, problem: "lifetime over limit" });
    if (category !== "necessary" && !input.consent.includes(category)) findings.push({ name: c.name, problem: "set without consent" });
  }
  return findings.sort((a, b) => a.name.localeCompare(b.name) || a.problem.localeCompare(b.problem));
}


export const SCRIPT_STORAGE_CAP_DAYS = 7;
export const REASK_DAYS = 180;
export const CAPPED_SHARE = 0.3;
export const YEAR_DAYS = 365;

export type Returner = { capped: boolean; granted: boolean; days: number[] };

// A third each come back every 3, 10 or 30 days on average.
export function returners(rng: Rng, count: number): Returner[] {
  return Array.from({ length: count }, () => {
    const capped = rng.next() < CAPPED_SHARE;
    const granted = choose(rng).size > 1;
    const mean = [3, 10, 30][Math.floor(rng.next() * 3)]!;
    const days: number[] = [];
    for (let d = 0; d < YEAR_DAYS; d += Math.max(1, Math.round(-Math.log(1 - rng.next()) * mean))) days.push(d);
    return { capped, granted, days };
  });
}

export const CONSENT_STORES = [
  { how: "nothing stored: ask on every visit", kind: "none" },
  { how: "localStorage, no expiry", kind: "local" },
  { how: "cookie set by script, 6-month Max-Age", kind: "script" },
  { how: "cookie set by the server, 6-month Max-Age", kind: "server" },
] as const;
export type ConsentStore = (typeof CONSENT_STORES)[number];

// Every visit has a click or tap, so a capped browser keeps script storage while gaps stay under 7 days.
export function remember(r: Returner, s: ConsentStore) {
  let answered = -1;
  let last = -1;
  let banners = 0;
  let stale = 0;
  for (const d of r.days) {
    const wiped = r.capped && s.kind !== "server" && d - last >= SCRIPT_STORAGE_CAP_DAYS;
    const expired = s.kind !== "local" && d - answered >= REASK_DAYS;
    if (s.kind === "none" || answered < 0 || wiped || expired) {
      banners++;
      answered = d;
    } else if (r.granted && d - answered >= REASK_DAYS) stale++;
    last = d;
  }
  return { banners, stale };
}

export function rememberRun(rs: Returner[], s: ConsentStore) {
  const mean = (xs: Returner[]) => (xs.length ? Math.round((xs.reduce((a, r) => a + remember(r, s).banners, 0) / xs.length) * 10) / 10 : 0);
  return { cappedBanners: mean(rs.filter((r) => r.capped)), otherBanners: mean(rs.filter((r) => !r.capped)), stale: rs.reduce((a, r) => a + remember(r, s).stale, 0) };
}
