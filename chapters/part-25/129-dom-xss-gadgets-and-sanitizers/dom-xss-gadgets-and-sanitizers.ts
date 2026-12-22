import type { Rng } from "../../../lib/rng.js";

export const KINDS = ["script tag", "event handler", "javascript: URL", "parser mutation", "clobbered DOM property", "clobbered app global", "framework gadget"] as const;
export type Kind = (typeof KINDS)[number];
const WEIGHTS = [0.1, 0.25, 0.15, 0.15, 0.1, 0.15, 0.1];

export type Payload = { kind: Kind; roll: number };

export function payloads(rng: Rng, n: number): Payload[] {
  return Array.from({ length: n }, () => {
    let r = rng.next();
    let i = 0;
    while (r >= WEIGHTS[i]!) r -= WEIGHTS[i++]!;
    return { kind: KINDS[i]!, roll: rng.next() };
  });
}

// Share of each kind a pipeline stops; a parser mutation slips through a library only while a bypass is unfixed.
export const PIPELINES = [
  { how: "a regex allowlist on the server, inserted with innerHTML", stops: [1, 0.85, 0.7, 0, 0, 0, 0], removesIds: false },
  { how: "DOMPurify in the browser, inserted with innerHTML", stops: [1, 1, 1, 0.98, 1, 0, 0], removesIds: false },
  { how: "DOMPurify, then a markdown step edits the string before innerHTML", stops: [1, 1, 1, 0.4, 1, 0, 0], removesIds: false },
  { how: "DOMPurify with SANITIZE_NAMED_PROPS and data- attributes off", stops: [1, 1, 1, 0.98, 1, 1, 1], removesIds: false },
  { how: "setHTML with id and name added to the default config", stops: [1, 1, 1, 1, 0, 0, 1], removesIds: false },
  { how: "setHTML with the default config, which drops id and name", stops: [1, 1, 1, 1, 1, 1, 1], removesIds: true },
] as const;
export type Pipeline = (typeof PIPELINES)[number];

// Of 10,000 legitimate comments, 4% link to headings inside themselves.
export function sanitize(ps: Payload[], p: Pipeline, comments = 10_000) {
  let ran = 0;
  const byKind = KINDS.map(() => 0);
  for (const x of ps) {
    const i = KINDS.indexOf(x.kind);
    if (x.roll < p.stops[i]!) continue;
    ran++;
    byKind[i]!++;
  }
  return { ran, byKind, anchorsBroken: p.removesIds ? Math.round(comments * 0.04) : 0 };
}

export type Sink = { tainted: boolean; thirdParty: boolean; type: "html" | "script-url" | "code"; reached: boolean; linted: boolean; isNew: boolean; knownHost: boolean };

// 1,200 sinks today plus 200 added over the next year; 3% receive attacker-influenced strings.
export function sinks(rng: Rng, existing: number, added: number): Sink[] {
  return Array.from({ length: existing + added }, (_, i) => {
    const r = rng.next();
    return {
      tainted: rng.next() < 0.03,
      thirdParty: rng.next() < 0.15,
      type: r < 0.8 ? "html" : r < 0.9 ? "script-url" : "code",
      reached: rng.next() < 0.85,
      linted: rng.next() < 0.7,
      isNew: i >= existing,
      knownHost: rng.next() < 0.8,
    };
  });
}

export const TT = [
  { how: "code review and a lint rule", mode: "lint" },
  { how: "Trusted Types report-only; fix the sinks reports show", mode: "report" },
  { how: "enforced, with a default policy that passes strings through", mode: "passthrough" },
  { how: "enforced, named policies in first-party code and a sanitizing default policy for libraries", mode: "enforce" },
] as const;
export type Tt = (typeof TT)[number];

export function trustedTypes(ss: Sink[], t: Tt) {
  let exploitable = 0;
  let broken = 0;
  for (const s of ss) {
    if (t.mode === "lint") {
      if (s.tainted && (s.thirdParty || !s.linted)) exploitable++;
    } else if (t.mode === "report") {
      if (s.tainted && (s.isNew || !s.reached)) exploitable++;
    } else if (t.mode === "passthrough") {
      if (s.tainted) exploitable++;
    } else if (s.thirdParty && (s.type === "code" || (s.type === "script-url" && !s.knownHost))) broken++;
  }
  return { exploitable, broken };
}

export type Attempt = { route: "__proto__" | "constructor" | "second parser"; gadget: boolean };

// Attackers aim at properties that known gadgets read 80% of the time; 30% of attempts go through a dependency's own merge.
export function attempts(rng: Rng, n: number): Attempt[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return { route: r < 0.3 ? "second parser" : r < 0.65 ? "constructor" : "__proto__", gadget: rng.next() < 0.8 };
  });
}

export const POLLUTION = [
  { how: "a deep-merge query parser with no checks", blocks: [], frozen: false },
  { how: "the parser drops __proto__ keys", blocks: ["__proto__"], frozen: false },
  { how: "the parser drops __proto__, constructor and prototype keys", blocks: ["__proto__", "constructor"], frozen: false },
  { how: "plus Object.freeze(Object.prototype) at startup", blocks: ["__proto__", "constructor"], frozen: true },
] as const;
export type Pollution = (typeof POLLUTION)[number];

export const LIBRARIES = { total: 40, patchPrototypesLate: 2 };

export function pollute(as: Attempt[], p: Pollution) {
  let polluted = 0;
  let xss = 0;
  for (const a of as) {
    if (p.frozen) continue;
    if (a.route !== "second parser" && (p.blocks as readonly string[]).includes(a.route)) continue;
    polluted++;
    if (a.gadget) xss++;
  }
  return { polluted, xss, librariesBroken: p.frozen ? LIBRARIES.patchPrototypesLate : 0 };
}

const BANNED = new Set(["__proto__", "constructor", "prototype"]);
const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== "object" || v === null) return false;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};

export function safeMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const obj of [target, source]) {
    for (const key of Object.keys(obj)) {
      if (BANNED.has(key)) continue;
      const v = obj[key];
      const prev = Object.hasOwn(out, key) ? out[key] : undefined;
      if (isPlain(v)) out[key] = safeMerge(isPlain(prev) ? prev : {}, v);
      else out[key] = v;
    }
  }
  return out;
}

export type ViolationReport = { directive: string; sourceFile: string; line: number; sample: string };

export function groupViolations(reports: ViolationReport[], ignorePrefixes: string[]) {
  const sinks = new Map<string, { sink: string; location: string; count: number; samples: string[] }>();
  const policies = new Map<string, number>();
  for (const r of reports) {
    if (ignorePrefixes.some((p) => r.sourceFile.startsWith(p))) continue;
    if (r.directive === "trusted-types") policies.set(r.sample, (policies.get(r.sample) ?? 0) + 1);
    if (r.directive !== "require-trusted-types-for") continue;
    const cut = r.sample.indexOf("|");
    const sink = cut < 0 ? r.sample : r.sample.slice(0, cut);
    const value = cut < 0 ? "" : r.sample.slice(cut + 1);
    const location = `${r.sourceFile}:${r.line}`;
    const key = `${sink}\u0000${location}`;
    const g = sinks.get(key) ?? { sink, location, count: 0, samples: [] };
    g.count++;
    if (g.samples.length < 3 && !g.samples.includes(value)) g.samples.push(value);
    sinks.set(key, g);
  }
  return {
    sinks: [...sinks.values()].sort((a, b) => b.count - a.count || a.location.localeCompare(b.location) || a.sink.localeCompare(b.sink)),
    policies: [...policies].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}
