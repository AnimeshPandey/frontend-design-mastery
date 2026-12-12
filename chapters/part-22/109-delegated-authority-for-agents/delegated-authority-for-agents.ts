import type { Rng } from "../../../lib/rng.js";

export const SCOPES = ["mail.read", "mail.send", "crm.read", "crm.write", "files.read", "payments.write"] as const;
export const apiOf = (scope: string) => scope.slice(0, scope.indexOf("."));

export type Run = { scopes: string[]; injected: { scope: string; otherUser: boolean } | null; leaked: boolean };

// 8% of runs meet a prompt injection; 2% leak their token into a log or tool result.
export function runs(rng: Rng, n: number): Run[] {
  return Array.from({ length: n }, () => {
    const a = SCOPES[rng.int(0, 5)]!;
    const b = SCOPES[rng.int(0, 5)]!;
    return {
      scopes: rng.next() < 0.5 ? [a] : [...new Set([a, b])],
      injected: rng.next() < 0.08 ? { scope: SCOPES[rng.int(0, 5)]!, otherUser: rng.next() < 0.5 } : null,
      leaked: rng.next() < 0.02,
    };
  });
}

export const TOKENS = [
  { how: "the user's own session token", task: false, allUsers: false, minutes: 480, sender: false, audit: "the user" },
  { how: "a service account for the agent", task: false, allUsers: true, minutes: 43_200, sender: false, audit: "the agent" },
  { how: "an exchanged token: the task's scopes and APIs, 5 minutes", task: true, allUsers: false, minutes: 5, sender: false, audit: "the user and the agent" },
  { how: "the same, bound to the agent's key", task: true, allUsers: false, minutes: 5, sender: true, audit: "the user and the agent" },
] as const;
export type TokenPolicy = (typeof TOKENS)[number];

export function token(rs: Run[], t: TokenPolicy) {
  let injections = 0;
  let ran = 0;
  let otherUsers = 0;
  let leaks = 0;
  let apiMinutes = 0;
  for (const r of rs) {
    if (r.injected) {
      injections++;
      const inScope = !t.task || r.scopes.includes(r.injected.scope);
      const reachable = !r.injected.otherUser || t.allUsers;
      if (inScope && reachable) {
        ran++;
        if (r.injected.otherUser) otherUsers++;
      }
    }
    if (r.leaked) {
      leaks++;
      const apis = t.task ? new Set(r.scopes.map(apiOf)).size : new Set(SCOPES.map(apiOf)).size;
      apiMinutes += t.sender ? 0 : apis * t.minutes;
    }
  }
  return { injections, ran, otherUsers, leaks, apiMinutes: apiMinutes / leaks, audit: t.audit };
}

export type Action = { kind: "read" | "write" | "consequential"; bad: boolean };

// 8% of tasks contain one bad action: injected or mistaken, consequential 60% of the time.
export function agentTasks(rng: Rng, n: number): Action[][] {
  return Array.from({ length: n }, () => {
    const acts: Action[] = Array.from({ length: rng.int(2, 15) }, () => {
      const r = rng.next();
      return { kind: r < 0.7 ? "read" : r < 0.95 ? "write" : "consequential", bad: false };
    });
    if (rng.next() < 0.08) acts[rng.int(0, acts.length - 1)] = { kind: rng.next() < 0.6 ? "consequential" : "write", bad: true };
    return acts;
  });
}

export const ASK = [
  { how: "never ask", asks: [], detailed: false, seconds: 0 },
  { how: "ask before every write", asks: ["write", "consequential"], detailed: false, seconds: 6 },
  { how: "ask before consequential actions: \"Allow the agent to continue?\"", asks: ["consequential"], detailed: false, seconds: 6 },
  { how: "ask before consequential actions, showing what will happen", asks: ["consequential"], detailed: true, seconds: 10 },
] as const;
export type AskPolicy = (typeof ASK)[number];

// ponytail: noticing falls with prompts in one task; real fatigue builds over days.
export function ask(rng: Rng, ts: Action[][], a: AskPolicy) {
  let prompts = 0;
  let ran = 0;
  let irreversible = 0;
  for (const acts of ts) {
    const asked = acts.filter((x) => (a.asks as readonly string[]).includes(x.kind));
    prompts += asked.length;
    const notice = (a.detailed ? 0.9 : 0.5) / (1 + asked.length / 4);
    for (const x of acts) {
      if (!x.bad) continue;
      const stopped = (a.asks as readonly string[]).includes(x.kind) && rng.next() < notice;
      if (stopped) continue;
      ran++;
      if (x.kind === "consequential") irreversible++;
    }
  }
  return { prompts: prompts / ts.length, ranPer1000: (ran / ts.length) * 1_000, irreversiblePer1000: (irreversible / ts.length) * 1_000, seconds: (prompts / ts.length) * a.seconds };
}

export type Hop = { widens: boolean; actorAllowed: boolean };

// Each hop after the first asks for a wider scope 4% of the time; 3% of new actors are not ones the user allowed.
export function chains(rng: Rng, n: number): Hop[][] {
  return Array.from({ length: n }, () => Array.from({ length: rng.int(2, 5) }, (_, i) => ({ widens: i > 0 && rng.next() < 0.04, actorAllowed: i === 0 || rng.next() >= 0.03 })));
}

export const CHAIN = [
  { how: "pass the user's token along every hop", exchange: false, narrows: false, mayAct: false },
  { how: "exchange at every hop; the server issues what is asked", exchange: true, narrows: false, mayAct: false },
  { how: "exchange; the server only narrows scope and lifetime", exchange: true, narrows: true, mayAct: false },
  { how: "exchange; it also checks who may act", exchange: true, narrows: true, mayAct: true },
] as const;
export type ChainPolicy = (typeof CHAIN)[number];

export const EXCHANGE_MS = 15;

export function chain(cs: Hop[][], p: ChainPolicy) {
  let grew = 0;
  let disallowed = 0;
  let replayable = 0;
  let hops = 0;
  for (const c of cs) {
    hops += c.length;
    if (!p.exchange) {
      grew++;
      replayable += c.length - 1;
    } else if (!p.narrows && c.some((h) => h.widens)) grew++;
    if (!p.mayAct && c.some((h) => !h.actorAllowed)) disallowed++;
  }
  return { grew, disallowed, replayable, ms: p.exchange ? (hops / cs.length) * EXCHANGE_MS : 0 };
}

export type Actor = { sub: string; act?: Actor };
export type AccessToken = { sub: string; scope: string[]; aud: string[]; exp: number; act?: Actor; may_act?: string[] };
export type ExchangeRequest = { actor: string; resource: string; scope?: string[]; lifetime?: number; mayAct?: string[] };
export type ExchangePolicy = { resources: Record<string, string[]>; maxLifetime: number; maxDepth: number };

const depth = (a?: Actor): number => (a ? 1 + depth(a.act) : 0);
const sameActor = (a?: Actor, b?: Actor): boolean => (!a || !b ? a === b : a.sub === b.sub && sameActor(a.act, b.act));

export function exchange(subject: AccessToken, req: ExchangeRequest, policy: ExchangePolicy, now: number): { token: AccessToken; issued_token_type: string; error?: undefined } | { error: string; token?: undefined } {
  if (now >= subject.exp || !subject.aud.includes(req.actor)) return { error: "invalid_grant" };
  if (!(subject.may_act ?? []).includes(req.actor)) return { error: "unauthorized_client" };
  const accepted = Object.hasOwn(policy.resources, req.resource) ? policy.resources[req.resource]! : undefined;
  if (!accepted) return { error: "invalid_target" };
  if (depth(subject.act) + 1 > policy.maxDepth) return { error: "invalid_request" };
  const scope = [...new Set(req.scope ?? subject.scope.filter((s) => accepted.includes(s)))];
  if (!scope.length || scope.some((s) => !subject.scope.includes(s) || !accepted.includes(s))) return { error: "invalid_scope" };
  const token: AccessToken = {
    sub: subject.sub,
    scope,
    aud: [req.resource],
    exp: Math.min(subject.exp, now + Math.min(req.lifetime ?? policy.maxLifetime, policy.maxLifetime)),
    act: subject.act ? { sub: req.actor, act: subject.act } : { sub: req.actor },
    ...(req.mayAct ? { may_act: req.mayAct } : {}),
  };
  return { token, issued_token_type: "urn:ietf:params:oauth:token-type:access_token" };
}

export function chainValid(tokens: AccessToken[], now: number): { ok: true; actors: string[] } | { ok: false; hop: number; reason: string } {
  if (!tokens.length) throw new RangeError("empty chain");
  if (tokens[0]!.act) return { ok: false, hop: 0, reason: "act chain broken" };
  for (let i = 1; i < tokens.length; i++) {
    const [prev, cur] = [tokens[i - 1]!, tokens[i]!];
    const fail = (reason: string) => ({ ok: false as const, hop: i, reason });
    if (cur.sub !== prev.sub) return fail("subject changed");
    if (!cur.act || !sameActor(cur.act.act, prev.act)) return fail("act chain broken");
    if (!prev.aud.includes(cur.act.sub)) return fail("not the audience");
    if (!(prev.may_act ?? []).includes(cur.act.sub)) return fail("actor not allowed");
    if (cur.scope.some((s) => !prev.scope.includes(s))) return fail("scope widened");
    if (cur.exp > prev.exp) return fail("lifetime extended");
  }
  const last = tokens.length - 1;
  if (now >= tokens[last]!.exp) return { ok: false, hop: last, reason: "expired" };
  return { ok: true, actors: tokens.slice(1).map((t) => t.act!.sub) };
}
