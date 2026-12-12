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
