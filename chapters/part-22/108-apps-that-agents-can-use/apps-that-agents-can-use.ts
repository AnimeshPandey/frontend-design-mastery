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

export type ActionParam = { name: string; type: "string" | "number" | "boolean"; enum?: string[]; required?: boolean; description?: string };
export type AppAction = { id: string; title: string; description: string; params: ActionParam[]; permission: string; views: string[]; effect: "read" | "write" | "irreversible" };

export function toolsFromActions(actions: AppAction[], { permissions, view }: { permissions: string[]; view?: string }) {
  const allowed = new Set(permissions);
  const tools = actions
    .filter((a) => allowed.has(a.permission) && (view === undefined || a.views.includes(view) || a.views.includes("*")))
    .map((a) => {
      const properties = Object.fromEntries(
        a.params.map((p) => [p.name, { type: p.type, ...(p.enum ? { enum: p.enum } : {}), ...(p.description ? { description: p.description } : {}) }]),
      );
      const required = a.params.filter((p) => p.required).map((p) => p.name);
      return {
        name: a.id.replace(/[^A-Za-z0-9_.-]+/g, "_").slice(0, 128),
        title: a.title,
        description: a.description,
        inputSchema: { type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false },
        annotations: { readOnlyHint: a.effect === "read", consequentialHint: a.effect === "irreversible" },
      };
    })
    .sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
  tools.forEach((t, i) => {
    if (i > 0 && tools[i - 1]!.name === t.name) throw new Error(`duplicate tool name ${t.name}`);
  });
  return tools;
}

export type SignedRequest = { method: string; authority: string; path: string; headers: Record<string, string> };

export function verifyAgent(req: SignedRequest, directory: Record<string, Record<string, string>>, now: number, verify: (base: string, signature: string, key: string) => boolean) {
  const fail = (reason: string) => ({ ok: false as const, reason });
  const input = req.headers["signature-input"];
  const signature = req.headers["signature"];
  const agentHeader = req.headers["signature-agent"];
  if (!input || !signature || !agentHeader) return fail("unsigned");
  const m = /^([A-Za-z][\w-]*)=(\(([^)]*)\)(.*))$/.exec(input.trim());
  if (!m) return fail("unsigned");
  const [, label, paramsText, list, rest] = m as unknown as [string, string, string, string, string];
  const components = [...list.matchAll(/"([^"]+)"/g)].map((c) => c[1]!);
  const params = Object.fromEntries([...rest.matchAll(/;([a-z]+)=("([^"]*)"|-?\d+)/g)].map((p) => [p[1]!, p[3] ?? Number(p[2])]));
  if (params.tag !== "web-bot-auth") return fail("wrong tag");
  const created = Number(params.created);
  const expires = Number(params.expires);
  if (!(now >= created)) return fail("not yet valid");
  if (!(now < expires)) return fail("expired");
  if (expires - created > 86_400) return fail("lifetime over 24 hours");
  if (!components.includes("@authority") && !components.includes("@target-uri")) return fail("authority not covered");
  if (!components.includes("signature-agent")) return fail("signature-agent not covered");
  const agent = agentHeader.trim().startsWith('"') ? agentHeader.trim().slice(1, -1) : new RegExp(`(?:^|,)\\s*${label}="([^"]+)"`).exec(agentHeader)?.[1];
  const keys = agent === undefined ? undefined : directory[agent];
  if (!agent || !keys) return fail("unknown agent");
  const key = keys[String(params.keyid)];
  if (key === undefined) return fail("unknown key");
  const value = (c: string) =>
    c === "@authority" ? req.authority.toLowerCase()
    : c === "@method" ? req.method.toUpperCase()
    : c === "@path" ? req.path
    : c === "@target-uri" ? `https://${req.authority.toLowerCase()}${req.path}`
    : req.headers[c]?.trim();
  const lines: string[] = [];
  for (const c of components) {
    const v = value(c);
    if (v === undefined) return fail(`missing component ${c}`);
    lines.push(`"${c}": ${v}`);
  }
  lines.push(`"@signature-params": ${paramsText}`);
  const sig = new RegExp(`(?:^|,)\\s*${label}=:([^:]*):`).exec(signature)?.[1];
  if (sig === undefined || !verify(lines.join("\n"), sig, key)) return fail("bad signature");
  return { ok: true as const, agent };
}
