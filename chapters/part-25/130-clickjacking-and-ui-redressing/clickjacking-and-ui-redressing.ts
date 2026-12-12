import type { Rng } from "../../../lib/rng.js";

export type Attack = "scripted frame" | "sandboxed frame" | "double-click swap";

// Attackers frame the page with an invisible overlay, sandbox the frame to stop frame-busting scripts, or swap windows mid double-click.
export function attacks(rng: Rng, n: number): { kind: Attack; lands: boolean }[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return { kind: r < 0.5 ? "scripted frame" : r < 0.75 ? "sandboxed frame" : "double-click swap", lands: rng.next() < 0.6 };
  });
}

export const FRAMING = [
  { how: "no defense (session cookie SameSite=None for SSO)", stops: [] as Attack[] },
  { how: "a frame-busting script", stops: ["scripted frame"] as Attack[] },
  { how: "session cookie SameSite=Lax", stops: ["scripted frame", "sandboxed frame"] as Attack[] },
  { how: "frame-ancestors 'none' and X-Frame-Options DENY", stops: ["scripted frame", "sandboxed frame"] as Attack[] },
  { how: "frame-ancestors plus a gesture check on sensitive buttons", stops: ["scripted frame", "sandboxed frame", "double-click swap"] as Attack[] },
] as const;
export type Framing = (typeof FRAMING)[number];

export function framing(as: { kind: Attack; lands: boolean }[], f: Framing) {
  const byKind: Record<Attack, number> = { "scripted frame": 0, "sandboxed frame": 0, "double-click swap": 0 };
  for (const a of as) if (a.lands && !f.stops.includes(a.kind)) byKind[a.kind]++;
  return { hijacked: byKind["scripted frame"] + byKind["sandboxed frame"] + byKind["double-click swap"], byKind };
}

export type EmbedClick = { malicious: boolean; supported: boolean; effects: boolean; abandons: boolean };

// A subscribe button embedded on 2,000 sites; 2% of clicks come from hosts that hide it under their own content.
export function embedClicks(rng: Rng, n: number): EmbedClick[] {
  return Array.from({ length: n }, () => ({
    malicious: rng.next() < 0.02,
    supported: rng.next() < 0.7,
    effects: rng.next() < 0.06,
    abandons: rng.next() < 0.2,
  }));
}

export const EMBED = [
  { how: "accept every click", mode: "accept" },
  { how: "confirm every action in a popup", mode: "popup" },
  { how: "IntersectionObserver v2 where supported, accept clicks elsewhere", mode: "visible-open" },
  { how: "IntersectionObserver v2 where supported, a popup elsewhere or when not visible", mode: "visible-popup" },
] as const;
export type Embed = (typeof EMBED)[number];

export function embed(cs: EmbedClick[], e: Embed) {
  let hijacked = 0;
  let lost = 0;
  let popups = 0;
  for (const c of cs) {
    const visible = c.supported && !c.malicious && !c.effects;
    const popup = e.mode === "popup" || (e.mode === "visible-popup" && !visible) || (e.mode === "visible-open" && c.supported && !visible);
    if (popup) {
      popups++;
      if (!c.malicious && c.abandons) lost++;
    } else if (c.malicious) hijacked++;
  }
  return { hijacked, lost, popups };
}

export type Person = { input: "mouse" | "keyboard" | "assistive" | "touch" };

// Legitimate people on a consent page: 25% on touch screens; on hover devices 4% use a screen reader or voice control.
export function people(rng: Rng, n: number): Person[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return { input: r < 0.25 ? "touch" : r < 0.28 ? "assistive" : r < 0.325 ? "keyboard" : "mouse" };
  });
}

export const GESTURE = [
  { how: "no gesture check", mode: "none" },
  { how: "buttons disabled until a mouse move or Tab", mode: "disable" },
  { how: "a click with no gesture first asks to click again", mode: "again" },
  { how: "re-authenticate with a passkey for every consent", mode: "reauth" },
] as const;
export type Gesture = (typeof GESTURE)[number];

export function gesture(ps: Person[], swaps: number, g: Gesture) {
  let lockedOut = 0;
  let extraSteps = 0;
  for (const p of ps) {
    if (g.mode === "reauth") extraSteps++;
    if (p.input !== "assistive") continue;
    if (g.mode === "disable") lockedOut++;
    if (g.mode === "again") extraSteps++;
  }
  return { hijacked: g.mode === "none" ? swaps : 0, lockedOut, extraSteps };
}

const sourceMatches = (src: string, origin: string, self: string) => {
  if (src === "'self'") return origin === self;
  const u = new URL(origin);
  if (/^[a-z][a-z0-9+.-]*:$/i.test(src)) return u.protocol === src.toLowerCase();
  const m = /^([a-z][a-z0-9+.-]*):\/\/(\*\.)?([^:/]+)(?::(\d+))?$/i.exec(src);
  if (!m) return false;
  const [, scheme, star, host, port] = m;
  if (u.protocol !== `${scheme!.toLowerCase()}:`) return false;
  if ((u.port || "") !== (port ?? "")) return false;
  const h = u.hostname.toLowerCase();
  return star ? h.endsWith(`.${host!.toLowerCase()}`) : h === host!.toLowerCase();
};

export function frameDecision(headers: { xFrameOptions?: string; csp?: string }, self: string, ancestors: string[]): "allowed" | "blocked" {
  if (ancestors.length === 0) return "allowed";
  const directive = (headers.csp ?? "").split(";").map((d) => d.trim().split(/\s+/)).find((d) => d[0]?.toLowerCase() === "frame-ancestors");
  if (directive) {
    const sources = directive.slice(1);
    if (sources.includes("'none'")) return "blocked";
    return ancestors.every((a) => sources.some((s) => sourceMatches(s, a, self))) ? "allowed" : "blocked";
  }
  const xfo = (headers.xFrameOptions ?? "").trim().toUpperCase();
  if (xfo === "DENY") return "blocked";
  if (xfo === "SAMEORIGIN") return ancestors.every((a) => a === self) ? "allowed" : "blocked";
  return "allowed";
}

export type GateEvent = { t: number; type: "focus" | "pointermove" | "keydown" | "click" };

export function gestureGate(events: GateEvent[], opts: { minGapMs: number }) {
  const accepted: number[] = [];
  const prompted: number[] = [];
  let gesture = false;
  let promptAt: number | null = null;
  for (const e of events) {
    if (e.type === "focus") {
      gesture = false;
      promptAt = null;
    } else if (e.type === "pointermove" || e.type === "keydown") gesture = true;
    else if (gesture) accepted.push(e.t);
    else if (promptAt === null) {
      promptAt = e.t;
      prompted.push(e.t);
    } else if (e.t - promptAt >= opts.minGapMs) {
      accepted.push(e.t);
      promptAt = null;
    }
  }
  return { accepted, prompted };
}
