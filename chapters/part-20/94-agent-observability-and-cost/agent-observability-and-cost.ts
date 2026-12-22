import type { Rng } from "../../../lib/rng.js";

export const PROVIDERS = ["alpha", "beta", "gamma"] as const;
export type Provider = (typeof PROVIDERS)[number];
export type Usage = { provider?: string; model?: string; inputTokens?: number; outputTokens?: number; totalTokens?: number; reasoningTokens?: number; cachedInputTokens?: number; cacheWriteInputTokens?: number };
export type Call = { provider: Provider; fresh: number; read: number; write: number; text: number; reasoning: number };
export type Raw = Record<string, number>;

// Dollars per million tokens; illustrative.
export const PRICE = { input: 3, cachedInput: 0.3, cacheWrite: 3.75, output: 15 };
export const MAX_OUTPUT = 8_192;

export function call(rng: Rng, provider: Provider = PROVIDERS[rng.int(0, 2)]!): Call {
  const prompt = rng.int(4_000, 60_000);
  const read = rng.next() < 0.7 ? Math.floor(prompt * (0.5 + 0.45 * rng.next())) : 0;
  const write = provider !== "gamma" && !read && rng.next() < 0.6 ? Math.floor(prompt * 0.8) : 0;
  return { provider, fresh: prompt - read - write, read, write, text: rng.int(80, 1_500), reasoning: rng.next() < 0.5 ? rng.int(200, 6_000) : 0 };
}

export const trueTokens = (c: Call) => c.fresh + c.read + c.write + c.text + c.reasoning;
export const trueCost = (c: Call) => (c.fresh * PRICE.input + c.read * PRICE.cachedInput + c.write * PRICE.cacheWrite + (c.text + c.reasoning) * PRICE.output) / 1e6;

export function raw(c: Call): Raw {
  const input = c.fresh + c.read + c.write;
  const output = c.text + c.reasoning;
  if (c.provider === "alpha") return { input_tokens: input, output_tokens: output, cached_tokens: c.read, cache_write_tokens: c.write, reasoning_tokens: c.reasoning };
  if (c.provider === "beta") return { input_tokens: c.fresh, cache_read_input_tokens: c.read, cache_creation_input_tokens: c.write, output_tokens: output };
  return { prompt_tokens: input, cached_tokens: c.read, completion_tokens: c.text, thoughts_tokens: c.reasoning };
}

export function toUsage(r: Raw, provider: Provider): Usage {
  if (provider === "alpha") return { provider, inputTokens: r.input_tokens!, outputTokens: r.output_tokens!, totalTokens: r.input_tokens! + r.output_tokens!, reasoningTokens: r.reasoning_tokens!, cachedInputTokens: r.cached_tokens!, cacheWriteInputTokens: r.cache_write_tokens! };
  if (provider === "beta") {
    const input = r.input_tokens! + r.cache_read_input_tokens! + r.cache_creation_input_tokens!;
    return { provider, inputTokens: input, outputTokens: r.output_tokens!, totalTokens: input + r.output_tokens!, cachedInputTokens: r.cache_read_input_tokens!, cacheWriteInputTokens: r.cache_creation_input_tokens! };
  }
  const output = r.completion_tokens! + r.thoughts_tokens!;
  return { provider, inputTokens: r.prompt_tokens!, outputTokens: output, totalTokens: r.prompt_tokens! + output, reasoningTokens: r.thoughts_tokens!, cachedInputTokens: r.cached_tokens! };
}

export function cost(u: Usage): number {
  const read = u.cachedInputTokens ?? 0;
  const write = u.cacheWriteInputTokens ?? 0;
  return ((u.inputTokens! - read - write) * PRICE.input + read * PRICE.cachedInput + write * PRICE.cacheWrite + u.outputTokens! * PRICE.output) / 1e6;
}

export const CONSUMERS = ["add input and output as reported", "add every count to the totals", "translate to AG-UI accounting, price each part"] as const;

export function counted(r: Raw, provider: Provider, consumer: (typeof CONSUMERS)[number]): { tokens: number; dollars: number } {
  if (consumer === CONSUMERS[2]) {
    const u = toUsage(r, provider);
    return { tokens: u.totalTokens!, dollars: cost(u) };
  }
  const input = r.input_tokens ?? r.prompt_tokens ?? 0;
  const output = r.output_tokens ?? r.completion_tokens ?? 0;
  if (consumer === CONSUMERS[0]) return { tokens: input + output, dollars: (input * PRICE.input + output * PRICE.output) / 1e6 };
  const read = r.cached_tokens ?? r.cache_read_input_tokens ?? 0;
  const write = r.cache_write_tokens ?? r.cache_creation_input_tokens ?? 0;
  const thought = r.reasoning_tokens ?? r.thoughts_tokens ?? 0;
  return { tokens: input + read + write + output + thought, dollars: (input * PRICE.input + read * PRICE.cachedInput + write * PRICE.cacheWrite + (output + thought) * PRICE.output) / 1e6 };
}

export type Ev = { type: string; timestamp: number; [k: string]: unknown };
const TOOLS = [["searchOrders", 120, 400], ["getCustomer", 40, 150], ["refundQuote", 200, 600]] as const;

export function trace(rng: Rng): Ev[] {
  const ev: Ev[] = [{ type: "RUN_STARTED", timestamp: 0 }];
  let t = rng.int(5, 60);
  let id = 0;
  for (let s = 0, steps = rng.int(2, 4); s < steps; s++) {
    const stepName = `step ${s + 1}`;
    ev.push({ type: "STEP_STARTED", timestamp: t, stepName });
    t += rng.int(20, 80);
    ev.push({ type: "TEXT_MESSAGE_START", timestamp: t, messageId: `m${s}` });
    t += rng.int(300, 2_500);
    ev.push({ type: "TEXT_MESSAGE_END", timestamp: t, messageId: `m${s}` });
    let end = t;
    for (let k = 0, n = s === steps - 1 ? 0 : rng.int(1, 3); k < n; k++) {
      const [name, lo, hi] = TOOLS[rng.int(0, 2)]!;
      const toolCallId = `c${id++}`;
      const start = t + rng.int(1, 30);
      const done = start + (name === "searchOrders" && rng.next() < 0.12 ? rng.int(3_000, 6_000) : rng.int(lo, hi));
      ev.push({ type: "TOOL_CALL_START", timestamp: start, toolCallId, toolCallName: name }, { type: "TOOL_CALL_END", timestamp: start, toolCallId }, { type: "TOOL_CALL_RESULT", timestamp: done, toolCallId });
      end = Math.max(end, done);
    }
    t = end + rng.int(10, 60);
    ev.push({ type: "STEP_FINISHED", timestamp: t, stepName });
  }
  ev.push({ type: "RUN_FINISHED", timestamp: t + rng.int(5, 30) });
  return ev.sort((a, b) => a.timestamp - b.timestamp);
}

export type Span = { id: string; label: string; start: number; end: number; parent?: string };

// ponytail: one run, steps in sequence, everything closes; challenge 1 handles subagents, errors and open spans.
export function spans(events: Ev[]): Span[] {
  const out: Span[] = [];
  const open = new Map<string, Span>();
  let step: string | undefined;
  const begin = (s: Span) => {
    out.push(s);
    open.set(s.id, s);
  };
  for (const e of events) {
    const t = e.timestamp;
    if (e.type === "RUN_STARTED") begin({ id: "run", label: "run overhead", start: t, end: t });
    else if (e.type === "STEP_STARTED") begin({ id: (step = `step:${e.stepName}`), label: "orchestration", start: t, end: t, parent: "run" });
    else if (e.type === "TEXT_MESSAGE_START") begin({ id: `msg:${e.messageId}`, label: "model", start: t, end: t, parent: step ?? "run" });
    else if (e.type === "TOOL_CALL_START") begin({ id: `tool:${e.toolCallId}`, label: `tool ${e.toolCallName}`, start: t, end: t, parent: step ?? "run" });
    else {
      const id = { RUN_FINISHED: "run", STEP_FINISHED: `step:${e.stepName}`, TEXT_MESSAGE_END: `msg:${e.messageId}`, TOOL_CALL_RESULT: `tool:${e.toolCallId}` }[e.type];
      const s = id ? open.get(id) : undefined;
      if (s) {
        s.end = t;
        open.delete(s.id);
      }
      if (e.type === "STEP_FINISHED") step = undefined;
    }
  }
  return out;
}

const covered = (xs: Span[]) => {
  let n = 0;
  let reach = -Infinity;
  for (const x of [...xs].sort((a, b) => a.start - b.start)) {
    n += Math.max(0, x.end - Math.max(x.start, reach));
    reach = Math.max(reach, x.end);
  }
  return n;
};

export const METHODS = ["add up every span's duration", "subtract time covered by children", "split each moment among the work running"] as const;

export function attribute(ss: Span[], method: (typeof METHODS)[number]): Map<string, number> {
  const out = new Map<string, number>();
  const add = (k: string, v: number) => out.set(k, (out.get(k) ?? 0) + v);
  if (method === METHODS[0]) for (const s of ss) add(s.label, s.end - s.start);
  else if (method === METHODS[1]) for (const s of ss) add(s.label, s.end - s.start - covered(ss.filter((c) => c.parent === s.id)));
  else {
    const cuts = [...new Set(ss.flatMap((s) => [s.start, s.end]))].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, b] = [cuts[i]!, cuts[i + 1]!];
      const active = ss.filter((s) => s.start <= a && s.end >= b);
      const leaves = active.filter((s) => !active.some((c) => c.parent === s.id));
      for (const s of leaves) add(s.label, (b - a) / leaves.length);
    }
  }
  return out;
}

export type Step = { cost: number; worst: number; tool: string };
export type Run = { loop: boolean; steps: Step[] };

export function day(rng: Rng, users: number): Run[][] {
  return Array.from({ length: users }, () =>
    Array.from({ length: rng.int(3, 12) }, () => {
      const loop = rng.next() < 0.04;
      const stuck = `searchOrders {"q":"${rng.int(1000, 9999)}"}`;
      return {
        loop,
        steps: Array.from({ length: loop ? 30 : rng.int(2, 6) }, (_, i) => {
          const c = call(rng, "alpha");
          return { cost: trueCost(c), worst: ((c.fresh + c.read + c.write) * Math.max(PRICE.input, PRICE.cacheWrite) + MAX_OUTPUT * PRICE.output) / 1e6, tool: loop && i > 0 ? stuck : `step ${i} ${rng.int(0, 99)}` };
        }),
      };
    }),
  );
}

export const GUARDS = ["no guard", "check the budget before each run", "reserve each call's worst case first", "reserve, and stop a run repeating a tool call"] as const;
export type Spend = { spent: number; legitStopped: number; loopsStopped: number };

export function spend(runs: Run[], budget: number, guard: (typeof GUARDS)[number]): Spend {
  const g = GUARDS.indexOf(guard);
  const r: Spend = { spent: 0, legitStopped: 0, loopsStopped: 0 };
  for (const run of runs) {
    const seen = new Map<string, number>();
    let done = 0;
    if (g === 1 && r.spent >= budget) {
      if (!run.loop) r.legitStopped++;
      continue;
    }
    for (const s of run.steps) {
      if (g >= 2 && r.spent + s.worst > budget) break;
      r.spent += s.cost;
      done++;
      seen.set(s.tool, (seen.get(s.tool) ?? 0) + 1);
      if (g === 3 && seen.get(s.tool)! >= 3) {
        r.loopsStopped++;
        break;
      }
    }
    if (!run.loop && done < run.steps.length) r.legitStopped++;
  }
  return r;
}

type Node = { kind: "run" | "step" | "subagent" | "message" | "tool"; id: string; name?: string; start: number; end: number; status: "ok" | "error" | "open" | "inferred"; children: Node[] };
type Loose = { type: string; [k: string]: any };

export function traceTree(events: Loose[]): Node | undefined {
  let run: Node | undefined;
  const open: Node[] = [];
  const steps = new Map<string, Node[]>();
  const subs = new Map<string, Node>();
  const byKey = new Map<string, Node>();
  const make = (kind: Node["kind"], id: string, t: number, parent: Node, name?: string, status: Node["status"] = "open") => {
    const n: Node = { kind, id, ...(name === undefined ? {} : { name }), start: t, end: t, status, children: [] };
    parent.children.push(n);
    if (status === "open") open.push(n);
    byKey.set(`${kind}:${id}`, n);
    return n;
  };
  const host = (owner: string, t: number): Node => {
    const top = steps.get(owner)?.at(-1);
    if (top) return top;
    if (!owner) return run!;
    if (!subs.has(owner)) subs.set(owner, make("subagent", owner, t, host("", t), undefined, "inferred"));
    return subs.get(owner)!;
  };
  const close = (n: Node | undefined, t: number, status: Node["status"]) => {
    if (!n || n.status !== "open") return;
    n.end = t;
    n.status = status;
    open.splice(open.indexOf(n), 1);
  };
  for (const e of events) {
    const t = e.timestamp as number;
    const owner = (e.subagentRunId as string | undefined) ?? "";
    if (e.type === "RUN_STARTED") open.push((run = { kind: "run", id: e.runId, start: t, end: t, status: "open", children: [] }));
    else if (e.type === "STEP_STARTED") steps.set(owner, [...(steps.get(owner) ?? []), make("step", e.stepName, t, host(owner, t))]);
    else if (e.type === "STEP_FINISHED") {
      const stack = steps.get(owner) ?? [];
      const i = stack.map((s) => s.id).lastIndexOf(e.stepName);
      if (i >= 0) close(stack.splice(i, 1)[0], t, "ok");
    } else if (e.type === "SUBAGENT_STARTED") subs.set(e.subagentRunId, make("subagent", e.subagentRunId, t, host("", t), e.name));
    else if (e.type === "SUBAGENT_FINISHED") close(subs.get(e.subagentRunId), t, "ok");
    else if (e.type === "SUBAGENT_ERROR") close(subs.get(e.subagentRunId), t, "error");
    else if (e.type === "TEXT_MESSAGE_START") make("message", e.messageId, t, host(owner, t));
    else if (e.type === "TEXT_MESSAGE_END") close(byKey.get(`message:${e.messageId}`), t, "ok");
    else if (e.type === "TOOL_CALL_START") make("tool", e.toolCallId, t, host(owner, t), e.toolCallName);
    else if (e.type === "TOOL_CALL_RESULT") close(byKey.get(`tool:${e.toolCallId}`), t, "ok");
    else if (e.type === "RUN_FINISHED" || e.type === "RUN_ERROR") for (const n of [...open]) close(n, t, e.type === "RUN_ERROR" ? "error" : "ok");
  }
  const last = (events.at(-1)?.timestamp as number | undefined) ?? 0;
  for (const n of open) n.end = last;
  const settle = (n: Node): number => {
    const ends = n.children.map(settle);
    if (n.status === "inferred") n.end = Math.max(n.end, ...ends);
    return n.end;
  };
  if (run) settle(run);
  return run;
}

type Price = { input: number; cachedInput: number; cacheWrite: number; output: number };

export function threadCost(events: Loose[], prices: Record<string, Price>) {
  let current: string | undefined;
  let cost = 0;
  let totalTokens = 0;
  const finished = new Set<string>();
  const failedRuns: string[] = [];
  const problems: string[] = [];
  const count = (runId: string, usage: Usage[] = []) => {
    for (const u of usage) {
      const p = prices[u.model ?? ""];
      const { inputTokens: i, outputTokens: o } = u;
      const bad = [
        !p && "no price",
        i === undefined && "inputTokens not reported",
        o === undefined && "outputTokens not reported",
        u.totalTokens !== undefined && i !== undefined && o !== undefined && u.totalTokens !== i + o && "totalTokens is not inputTokens plus outputTokens",
        (u.cachedInputTokens ?? 0) + (u.cacheWriteInputTokens ?? 0) > (i ?? Infinity) && "cache counts exceed inputTokens",
        (u.reasoningTokens ?? 0) > (o ?? Infinity) && "reasoningTokens exceed outputTokens",
      ].filter((x): x is string => typeof x === "string");
      if (bad.length || !p || i === undefined || o === undefined) {
        problems.push(...bad.map((b) => `${runId} ${u.model}: ${b}`));
        continue;
      }
      const read = u.cachedInputTokens ?? 0;
      const write = u.cacheWriteInputTokens ?? 0;
      cost += ((i - read - write) * p.input + read * p.cachedInput + write * p.cacheWrite + o * p.output) / 1e6;
      totalTokens += i + o;
    }
  };
  for (const e of events) {
    if (e.type === "RUN_STARTED") current = e.runId;
    else if (!current) continue;
    else if (e.type === "RUN_FINISHED") {
      finished.add(current);
      count(current, e.usage);
    } else if (e.type === "RUN_ERROR") {
      if (!failedRuns.includes(current)) failedRuns.push(current);
      if (!finished.has(current)) count(current, e.usage);
    }
  }
  return { cost, totalTokens, failedRuns, problems };
}
