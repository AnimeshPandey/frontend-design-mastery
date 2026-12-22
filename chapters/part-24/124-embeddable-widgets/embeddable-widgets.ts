import type { Rng } from "../../../lib/rng.js";

export type Host = { globalCss: boolean; inherits: boolean; leaks: boolean; globals: boolean; tall: boolean };

// 40% of host pages style elements by tag or with *, which hits injected markup; 20% set inherited fonts or colors
// the widget does not expect; the widget's own rules leak onto 15% of hosts; 8% patch built-ins or define colliding
// globals; on 35% the widget's content grows past a fixed frame height.
export function hosts(rng: Rng, n: number): Host[] {
  return Array.from({ length: n }, () => ({ globalCss: rng.next() < 0.4, inherits: rng.next() < 0.2, leaks: rng.next() < 0.15, globals: rng.next() < 0.08, tall: rng.next() < 0.35 }));
}

export const EMBED = [
  { how: "a script adds the widget's markup to the host page", dom: "page", resize: false },
  { how: "a script attaches the widget in a shadow root", dom: "shadow", resize: false },
  { how: "an iframe with a fixed height", dom: "frame", resize: false },
  { how: "an iframe that reports its height with postMessage", dom: "frame", resize: true },
] as const;
export type Embed = (typeof EMBED)[number];

export function embed(hs: Host[], p: Embed) {
  let wrong = 0;
  let breaksHost = 0;
  let collide = 0;
  let readable = 0;
  for (const h of hs) {
    if (p.dom === "page" ? h.globalCss || h.inherits : p.dom === "shadow" ? h.inherits : !p.resize && h.tall) wrong++;
    if (p.dom === "page" && h.leaks) breaksHost++;
    if (p.dom !== "frame" && h.globals) collide++;
    if (p.dom !== "frame") readable++;
  }
  return { wrong, breaksHost, collide, readable };
}

export type Visitor = { blocks: boolean; signedIn: boolean; sites: number };

// 65% use Chrome, where 5% block third-party cookies; 35% use Safari or Firefox, which block or partition them by default.
// 70% are already signed in on the widget's own site; each visits 1-6 sites that embed the widget.
export function visitors(rng: Rng, n: number): Visitor[] {
  return Array.from({ length: n }, () => {
    const chrome = rng.next() < 0.65;
    const blocked = rng.next() < 0.05;
    return { blocks: !chrome || blocked, signedIn: rng.next() < 0.7, sites: 1 + Math.floor(6 * rng.next()) };
  });
}

export const SIGNIN = [
  { how: "a normal cookie from the widget's own site", mode: "cookie", hostWork: false },
  { how: "a partitioned cookie: sign in again inside each host site", mode: "partitioned", hostWork: false },
  { how: "ask for storage access when the person clicks", mode: "access", hostWork: false },
  { how: "the host's server hands the widget a short-lived token", mode: "token", hostWork: true },
] as const;
export type SignIn = (typeof SIGNIN)[number];

export function signIn(vs: Visitor[], p: SignIn) {
  let visits = 0;
  let stuck = 0;
  let prompts = 0;
  for (const v of vs) {
    visits += v.sites;
    if (p.mode === "cookie") {
      if (v.blocks) stuck += v.sites;
      else if (!v.signedIn) prompts += 1;
    }
    if (p.mode === "partitioned") prompts += v.sites;
    if (p.mode === "access") prompts += (v.signedIn ? 0 : 1) + (v.blocks ? v.sites : 0);
  }
  return { stuck: (stuck / visits) * 100, prompts: prompts / vs.length, hostWork: p.hostWork };
}

export const DAYS = 730;
export const BREAKING = [150, 330, 510, 690];
export const FIXES = [90, 270, 450, 630];
export const SUPPORT = 365;
export const RELEASES = 24;

export type Integrator = { delay: number; never: boolean };

// After a release asks them to, host sites take 1-180 days (log-uniform) to change their integration; 20% never do.
export function integrators(rng: Rng, n: number): Integrator[] {
  return Array.from({ length: n }, () => ({ delay: 180 ** rng.next(), never: rng.next() < 0.2 }));
}

export const VERSIONS = [
  { how: "one URL that always serves the latest version", mode: "latest" },
  { how: "each host pins an exact version", mode: "pinned" },
  { how: "the major version in the URL; old majors get fixes for 12 months", mode: "major" },
  { how: "one URL; the host names the API version it was built against", mode: "dated" },
] as const;
export type Versions = (typeof VERSIONS)[number];

const lag = (i: Integrator, from: number) => (i.never ? DAYS - from : Math.min(i.delay, DAYS - from));

export function release(is: Integrator[], p: Versions) {
  let broken = 0;
  let exposed = 0;
  for (const i of is) {
    if (p.mode === "latest") for (const b of BREAKING) broken += lag(i, b);
    if (p.mode === "pinned") for (const f of FIXES) exposed += lag(i, f);
    if (p.mode === "major") {
      for (const f of FIXES) {
        const on = i.never ? 0 : BREAKING.filter((b) => b + i.delay <= f).length;
        const supported = on === BREAKING.length || BREAKING[on]! + SUPPORT > f;
        if (!supported) exposed += i.never ? DAYS - f : 0;
      }
    }
  }
  const kept = { latest: 1, pinned: RELEASES, major: 0, dated: 1 + BREAKING.length }[p.mode];
  const majors = Math.max(...[0, ...BREAKING].map((d) => 1 + BREAKING.filter((b) => b <= d).length - BREAKING.filter((b) => b + SUPPORT <= d).length));
  return { broken: broken / is.length, exposed: exposed / is.length, kept: p.mode === "major" ? majors : kept };
}

type Policy = { origins: string[]; source?: unknown; protocol: string; versions: number[]; types: string[] };
type Checked = { ok: true; version: number; type: string; payload: unknown } | { ok: false; reason: string };

export function checkMessage(event: { origin: string; source: unknown; data: unknown }, policy: Policy): Checked {
  if (event.origin === "null" || !policy.origins.includes(event.origin)) return { ok: false, reason: "wrong origin" };
  if (policy.source !== undefined && event.source !== policy.source) return { ok: false, reason: "wrong source" };
  const d = event.data as { protocol?: unknown; version?: unknown; type?: unknown; payload?: unknown } | null;
  if (typeof d !== "object" || d === null || d.protocol !== policy.protocol) return { ok: false, reason: "not ours" };
  const m = typeof d.version === "string" ? /^(\d+)\.(\d+)$/.exec(d.version) : null;
  if (!m || !policy.versions.includes(Number(m[1]))) return { ok: false, reason: "unsupported version" };
  if (typeof d.type !== "string" || !policy.types.includes(d.type)) return { ok: false, reason: "unknown type" };
  return { ok: true, version: Number(m[1]), type: d.type, payload: d.payload };
}

type Cookie = { name: string; host: string; secure: boolean; partition?: string };

function siteOf(u: string, suffixes: string[]) {
  const url = new URL(u);
  const labels = url.hostname.split(".");
  let n = 1;
  for (const s of suffixes) {
    const k = s.split(".").length;
    if (k > n && (url.hostname === s || url.hostname.endsWith("." + s))) n = k;
  }
  return `${url.protocol}//${labels.slice(-Math.min(labels.length, n + 1)).join(".")}`;
}

export function cookiesFor(jar: Cookie[], request: { url: string; topLevel: string; blockThirdParty: boolean }, suffixes: string[]) {
  const url = new URL(request.url);
  const top = siteOf(request.topLevel, suffixes);
  const sameSite = siteOf(request.url, suffixes) === top;
  return jar
    .filter((c) => {
      if (c.host !== url.hostname) return false;
      if (c.secure && url.protocol !== "https:") return false;
      if (c.partition !== undefined) return c.secure && c.partition === top;
      return sameSite || !request.blockThirdParty;
    })
    .map((c) => c.name);
}
