import type { Rng } from "../../../lib/rng.js";

export type Risk = "read" | "reversible" | "irreversible";
export type Tool = { where: "frontend" | "agent"; risk: Risk; required: string[] };
export const TOOLS: Record<string, Tool> = {
  searchOrders: { where: "agent", risk: "read", required: ["query"] },
  showChart: { where: "frontend", risk: "read", required: ["metric", "days"] },
  fillForm: { where: "frontend", risk: "reversible", required: ["field", "value"] },
  updateAddress: { where: "agent", risk: "reversible", required: ["orderId", "address"] },
  issueRefund: { where: "agent", risk: "irreversible", required: ["orderId", "amount"] },
  sendEmail: { where: "agent", risk: "irreversible", required: ["to", "body"] },
};

export type Call = { id: string; name: string; args: Record<string, unknown>; wrong: boolean };
export type Ev = { type: string; [k: string]: unknown };

const pick = <T>(rng: Rng, xs: T[]) => xs[rng.int(0, xs.length - 1)]!;

function argsFor(rng: Rng, name: string): Record<string, unknown> {
  const orderId = `A-${rng.int(1000, 9999)}`;
  switch (name) {
    case "searchOrders":
      return { query: pick(rng, ["late delivery", "damaged item", "refund status"]), limit: rng.int(3, 20) };
    case "showChart":
      return { metric: pick(rng, ["refunds", "tickets"]), days: rng.int(7, 90) };
    case "fillForm":
      return { field: pick(rng, ["address", "phone", "notes"]), value: pick(rng, ["12 Elm Street", "+44 20 7946 0958", "call after 5pm"]) };
    case "updateAddress":
      return { orderId, address: `${rng.int(1, 250)} ${pick(rng, ["Elm Street", "Station Road", "Mill Lane"])}` };
    case "issueRefund":
      return { orderId, amount: rng.int(1000, 99999) / 100, reason: pick(rng, ["damaged", "late", "wrong item"]) };
    default:
      return { to: `customer${rng.int(1, 999)}@example.com`, body: "Your refund has been issued and should arrive within 5 working days." };
  }
}

const MIX = ["searchOrders", "searchOrders", "searchOrders", "showChart", "fillForm", "fillForm", "updateAddress", "issueRefund", "sendEmail"];

export function session(rng: Rng, runs = 200, wrongRate = 0.1): Call[][] {
  let n = 0;
  return Array.from({ length: runs }, () =>
    Array.from({ length: rng.int(1, 3) }, () => {
      const name = pick(rng, MIX);
      return { id: `call-${++n}`, name, args: argsFor(rng, name), wrong: rng.next() < wrongRate };
    }),
  );
}

export function deltas(rng: Rng, text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; ) {
    const k = rng.int(1, 8);
    out.push(text.slice(i, i + k));
    i += k;
  }
  return out;
}

export function runEvents(rng: Rng, calls: Call[], runId: string, listPending: boolean): Ev[] {
  const ev: Ev[] = [{ type: "RUN_STARTED", threadId: "thr-1", runId }];
  const interrupts: { id: string; reason: string; toolCallId: string; message: string }[] = [];
  const pending: string[] = [];
  for (const c of calls) {
    ev.push({ type: "TOOL_CALL_START", toolCallId: c.id, toolCallName: c.name });
    for (const delta of deltas(rng, JSON.stringify(c.args))) ev.push({ type: "TOOL_CALL_ARGS", toolCallId: c.id, delta });
    ev.push({ type: "TOOL_CALL_END", toolCallId: c.id });
    const t = TOOLS[c.name]!;
    if (t.where === "frontend") pending.push(c.id);
    else if (t.risk === "irreversible") interrupts.push({ id: `int-${c.id}`, reason: "approval", toolCallId: c.id, message: `Allow ${c.name}?` });
    else ev.push({ type: "TOOL_CALL_RESULT", messageId: `res-${c.id}`, toolCallId: c.id, content: "ok" });
  }
  const outcome = interrupts.length ? { type: "interrupt", interrupts } : pending.length && listPending ? { type: "success", pendingToolCallIds: pending } : undefined;
  ev.push({ type: "RUN_FINISHED", threadId: "thr-1", runId, ...(outcome ? { outcome } : {}) });
  return ev;
}

type Outcome = { type?: string; pendingToolCallIds?: string[]; interrupts?: { id: string; toolCallId?: string }[] };
export const outcomeOf = (events: Ev[]) => (events.at(-1)?.outcome ?? {}) as Outcome;

export function pendingFromStream(events: Ev[]): string[] {
  const answered = new Set(events.filter((e) => e.type === "TOOL_CALL_RESULT").map((e) => e.toolCallId));
  const gated = new Set((outcomeOf(events).interrupts ?? []).map((i) => i.toolCallId));
  const started = events.filter((e) => e.type === "TOOL_CALL_START").map((e) => e.toolCallId as string);
  return [...new Set(started)].filter((id) => !answered.has(id) && !gated.has(id));
}

export const argDeltas = (events: Ev[], id: string) => events.filter((e) => e.type === "TOOL_CALL_ARGS" && e.toolCallId === id).map((e) => e.delta as string);

// ponytail: closes strings and containers only; challenge 1 handles cut numbers, literals and escapes.
export function closeJsonLite(prefix: string): unknown {
  const stack: string[] = [];
  let inString = false;
  for (let i = 0; i < prefix.length; i++) {
    const ch = prefix[i]!;
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") stack.push(ch === "{" ? "}" : "]");
    else if (ch === "}" || ch === "]") stack.pop();
  }
  let s = (inString ? prefix + '"' : prefix).replace(/,\s*$/, "");
  if (stack.at(-1) === "}") s = s.replace(/([{,])\s*"[^"]*"\s*:?\s*$/, (_, lead: string) => (lead === "{" ? "{" : ""));
  try {
    return JSON.parse(s + stack.reverse().join(""));
  } catch {
    return undefined;
  }
}

export function eagerAction(chunks: string[], name: string, final: Record<string, unknown>): { acted: boolean; correct: boolean } {
  const req = TOOLS[name]!.required;
  let prefix = "";
  for (const d of chunks) {
    prefix += d;
    const v = closeJsonLite(prefix) as Record<string, unknown> | undefined;
    if (v && typeof v === "object" && req.every((k) => k in v)) return { acted: true, correct: req.every((k) => JSON.stringify(v[k]) === JSON.stringify(final[k])) };
  }
  return { acted: false, correct: true };
}

export function roundTrip(runs: Ev[][]) {
  const pending = runs.map(pendingFromStream);
  const listed = runs.map((r) => outcomeOf(r).pendingToolCallIds ?? []);
  const total = pending.reduce((n, p) => n + p.length, 0);
  return {
    runsWithPending: pending.filter((p) => p.length).length,
    frontendCalls: total,
    listOmitted: pending.filter((p, i) => p.length && !listed[i]!.length).length,
    trustListDangling: pending.reduce((n, p, i) => n + p.filter((id) => !listed[i]!.includes(id)).length, 0),
    interrupts: runs.reduce((n, r) => n + (outcomeOf(r).interrupts?.length ?? 0), 0),
  };
}

export const POLICIES: Record<string, (r: Risk) => boolean> = {
  "ask for every call": () => true,
  "ask for none": () => false,
  "ask by risk": (r) => r === "irreversible",
};

// Illustrative, not measured: each prompt makes the next less likely to be read.
export const catchChance = (promptsSoFar: number) => 0.9 / (1 + promptsSoFar / 25);

export function approvals(calls: Call[], ask: (r: Risk) => boolean) {
  let prompts = 0;
  let unconsented = 0;
  let wrongIrreversible = 0;
  let expectedThrough = 0;
  for (const c of calls) {
    const risk = TOOLS[c.name]!.risk;
    const asked = ask(risk);
    const read = asked ? catchChance(prompts++) : 0;
    if (!asked && risk === "irreversible") unconsented++;
    if (c.wrong && risk === "irreversible") {
      wrongIrreversible++;
      expectedThrough += 1 - read;
    }
  }
  return { prompts, unconsented, wrongIrreversible, expectedThrough, lastRead: prompts ? catchChance(prompts - 1) : 0 };
}

export function parsePartialJson(text: string): unknown {
  let i = 0;
  const ws = () => {
    while (i < text.length && " \t\n\r".includes(text[i]!)) i++;
  };
  const end = () => i >= text.length;
  const fail = (): never => {
    throw new SyntaxError(`unexpected ${JSON.stringify(text[i])} at ${i}`);
  };
  const CUT = Symbol("cut");
  const str = (): string => {
    i++;
    let out = "";
    while (!end()) {
      const ch = text[i]!;
      if (ch === '"') {
        i++;
        return out;
      }
      if (ch !== "\\") {
        out += ch;
        i++;
        continue;
      }
      const esc = text[i + 1];
      if (esc === undefined) return (i = text.length), out;
      if (esc === "u") {
        const hex = text.slice(i + 2, i + 6);
        if (hex.length < 4 && /^[0-9a-fA-F]*$/.test(hex)) return (i = text.length), out;
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail();
        out += String.fromCharCode(parseInt(hex, 16));
        i += 6;
        continue;
      }
      const map: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
      if (!(esc in map)) fail();
      out += map[esc]!;
      i += 2;
    }
    return out;
  };
  const value = (): unknown => {
    ws();
    if (end()) return CUT;
    const ch = text[i]!;
    if (ch === "{") {
      i++;
      const obj: Record<string, unknown> = {};
      for (let first = true; ; first = false) {
        ws();
        if (end()) return obj;
        if (text[i] === "}" && first) return i++, obj;
        if (!first) {
          if (text[i] === "}") return i++, obj;
          if (text[i] !== ",") fail();
          i++;
          ws();
          if (end()) return obj;
        }
        if (text[i] !== '"') fail();
        const key = str();
        ws();
        if (end()) return obj;
        if (text[i] !== ":") fail();
        i++;
        const v = value();
        if (v === CUT) return obj;
        obj[key] = v;
      }
    }
    if (ch === "[") {
      i++;
      const arr: unknown[] = [];
      for (let first = true; ; first = false) {
        ws();
        if (end()) return arr;
        if (text[i] === "]") return i++, arr;
        if (!first) {
          if (text[i] !== ",") fail();
          i++;
        }
        const v = value();
        if (v === CUT) return arr;
        arr.push(v);
      }
    }
    if (ch === '"') return str();
    for (const [word, v] of [["true", true], ["false", false], ["null", null]] as const) {
      const rest = text.slice(i, i + word.length);
      if (rest === word) return (i += word.length), v;
      if (word.startsWith(rest) && i + rest.length === text.length) return (i = text.length), CUT;
    }
    const m = /^-?(?:0|[1-9]\d*)?(?:\.\d*)?(?:[eE][+-]?\d*)?/.exec(text.slice(i))![0];
    if (!m) fail();
    i += m.length;
    const valid = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(m)?.[0];
    if (!valid) return end() ? CUT : fail();
    if (valid.length < m.length && !end()) fail();
    return Number(valid);
  };
  const v = value();
  ws();
  if (!end()) fail();
  return v === CUT ? undefined : v;
}

type Interrupt = { id: string; reason: string; toolCallId?: string; expiresAt?: string };
type ResumeEntry = { interruptId: string; status: string; payload?: unknown };

export function checkResume(interrupts: Interrupt[], entries: ResumeEntry[], now: string) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const known = new Set(interrupts.map((x) => x.id));
  for (const e of entries) if (!known.has(e.interruptId)) warnings.push(`entry for unknown interrupt ${e.interruptId} ignored`);
  for (const x of interrupts) {
    const mine = entries.filter((e) => e.interruptId === x.id);
    if (!mine.length) {
      errors.push(`interrupt ${x.id} is uncovered: answer or abandon it`);
      continue;
    }
    if (mine.length > 1) {
      errors.push(`interrupt ${x.id} has duplicate entries`);
      continue;
    }
    const e = mine[0]!;
    if (e.status !== "resolved" && e.status !== "cancelled") errors.push(`interrupt ${x.id}: status must be resolved or cancelled`);
    else if ("payload" in e && e.payload === null) errors.push(`interrupt ${x.id}: payload must not be null`);
    else if (e.status === "resolved" && x.expiresAt !== undefined && Date.parse(x.expiresAt) <= Date.parse(now)) errors.push(`interrupt ${x.id} expired: it can only be abandoned`);
  }
  return { errors, warnings };
}
