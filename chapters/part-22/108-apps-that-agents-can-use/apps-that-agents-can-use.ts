import type { Rng } from "../../../lib/rng.js";

export type Task = { steps: boolean[]; calls: number };

// Each UI step hits a control without an accessible name 15% of the time.
export function tasks(rng: Rng, n: number): Task[] {
  return Array.from({ length: n }, () => ({ steps: Array.from({ length: rng.int(4, 25) }, () => rng.next() < 0.15), calls: rng.int(1, 4) }));
}

// Per-step success, tokens and seconds are illustrative.
export const DRIVE = [
  { how: "screenshots, clicks at coordinates", ok: 0.95, unnamedOk: 0.95, tokens: 1_800, seconds: 4.5, tools: false, named: false },
  { how: "accessibility tree, 15% of controls unnamed", ok: 0.985, unnamedOk: 0.6, tokens: 3_200, seconds: 3, tools: false, named: false },
  { how: "accessibility tree, every control named", ok: 0.985, unnamedOk: 0.985, tokens: 3_200, seconds: 3, tools: false, named: true },
  { how: "tools the page declares", ok: 0.995, unnamedOk: 0.995, tokens: 1_400, seconds: 2.5, tools: true, named: true },
] as const;
export type Drive = { how: string; ok: number; unnamedOk: number; tokens: number; seconds: number; tools: boolean; named: boolean };

// A failed step is noticed and retried once; a second failure ends the task.
export function drive(rng: Rng, ts: Task[], d: Drive) {
  let done = 0;
  let steps = 0;
  for (const t of ts) {
    const work = d.tools ? Array.from({ length: t.calls }, () => false) : t.steps;
    let ok = true;
    for (const unnamed of work) {
      const p = unnamed && !d.named ? d.unnamedOk : d.ok;
      steps++;
      if (rng.next() < p) continue;
      steps++;
      if (rng.next() >= p) {
        ok = false;
        break;
      }
    }
    if (ok) done++;
  }
  return { done: done / ts.length, steps: steps / ts.length, tokens: (steps / ts.length) * d.tokens, seconds: (steps / ts.length) * d.seconds };
}

export type Traffic = { kind: "agent" | "spoofer" | "replay"; signs: boolean; listedIp: boolean; delay: number; samePath: boolean };

export function traffic(rng: Rng, n: number): Traffic[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    const kind = r < 0.8 ? "agent" : r < 0.95 ? "spoofer" : "replay";
    return {
      kind,
      signs: kind === "agent" ? rng.next() < 0.9 : kind === "replay",
      listedIp: kind === "agent" ? rng.next() < 0.85 : rng.next() < 0.03,
      delay: rng.int(1, 6 * 3_600),
      samePath: rng.next() < 0.1,
    };
  });
}

export const ADMIT = [
  { how: "the agent's User-Agent string", check: "ua" },
  { how: "User-Agent and the vendor's published IP ranges", check: "ip" },
  { how: "signature over @authority, valid 24 hours", check: "sig", lifetime: 86_400, path: false },
  { how: "signature over @authority, @method and @path, valid 60 s", check: "sig", lifetime: 60, path: true },
] as const;
export type Admit = (typeof ADMIT)[number];

export function admits(t: Traffic, a: Admit): boolean {
  if (a.check === "ua") return true;
  if (a.check === "ip") return t.listedIp;
  if (!t.signs) return false;
  if (t.kind !== "replay") return true;
  return t.delay < a.lifetime && (!a.path || t.samePath);
}

export function admitting(ts: Traffic[], a: Admit) {
  const bad = ts.filter((t) => t.kind !== "agent");
  const good = ts.filter((t) => t.kind === "agent");
  return { letThrough: bad.filter((t) => admits(t, a)).length, of: bad.length, blocked: good.filter((t) => !admits(t, a)).length, agents: good.length };
}

export const ACTIONS = 80;
export const SCHEMA_TOKENS = 120;
export const EXPOSE = [
  { how: "every action as a tool", tools: 80, byPermission: false, marked: false },
  { how: "actions the user may call", tools: 45, byPermission: true, marked: false },
  { how: "actions the user may call in this view", tools: 9, byPermission: true, marked: false },
  { how: "the same, irreversible ones marked consequential", tools: 9, byPermission: true, marked: true },
] as const;
export type Expose = (typeof EXPOSE)[number];

// ponytail: wrong-tool rate grows linearly with tools in view; real selection error depends on naming.
export function expose(rng: Rng, ts: Task[], e: Expose) {
  let calls = 0;
  let wrong = 0;
  let refused = 0;
  let unasked = 0;
  for (const t of ts) {
    for (let c = 0; c < t.calls; c++) {
      calls++;
      if (rng.next() < 0.0015 * e.tools) wrong++;
    }
    if (rng.next() < 0.2 && !e.byPermission) refused++;
    if (rng.next() < 0.1 && !e.marked) unasked++;
  }
  return { schemaTokens: e.tools * SCHEMA_TOKENS, wrongPer1000: (wrong / calls) * 1_000, refusedPer1000: (refused / ts.length) * 1_000, unaskedPer1000: (unasked / ts.length) * 1_000 };
}
