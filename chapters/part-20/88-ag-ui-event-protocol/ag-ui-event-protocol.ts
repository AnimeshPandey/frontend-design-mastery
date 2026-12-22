import type { Rng } from "../../../lib/rng.js";

export const FAMILIES: Record<string, string[]> = {
  "runs and steps": ["RUN_STARTED", "RUN_FINISHED", "RUN_ERROR", "STEP_STARTED", "STEP_FINISHED"],
  "text messages": ["TEXT_MESSAGE_START", "TEXT_MESSAGE_CONTENT", "TEXT_MESSAGE_END", "TEXT_MESSAGE_CHUNK"],
  "tool calls": ["TOOL_CALL_START", "TOOL_CALL_ARGS", "TOOL_CALL_END", "TOOL_CALL_CHUNK", "TOOL_CALL_RESULT"],
  reasoning: ["REASONING_START", "REASONING_END", "REASONING_MESSAGE_START", "REASONING_MESSAGE_CONTENT", "REASONING_MESSAGE_END", "REASONING_MESSAGE_CHUNK", "REASONING_ENCRYPTED_VALUE"],
  state: ["STATE_SNAPSHOT", "STATE_DELTA", "MESSAGES_SNAPSHOT"],
  activity: ["ACTIVITY_SNAPSHOT", "ACTIVITY_DELTA"],
  subagents: ["SUBAGENT_STARTED", "SUBAGENT_FINISHED", "SUBAGENT_ERROR"],
  passthrough: ["RAW", "CUSTOM"],
};
export const EVENT_TYPES = new Set(Object.values(FAMILIES).flat());
export const familyOf = (type: string) => Object.keys(FAMILIES).find((f) => FAMILIES[f]!.includes(type));

export type Ev = { type: string; [k: string]: unknown };
export type Message = { id: string; role: string; content: string };
export type ToolCall = { id: string; name: string; args: string; parentMessageId?: string; result?: string };
export type Status = "idle" | "running" | "succeeded" | "interrupted" | "cancelled" | "failed" | "rejected" | "truncated";

export type Client = {
  status: Status;
  messages: Message[];
  toolCalls: ToolCall[];
  state: unknown;
  steps: string[];
  open: Set<string>;
  warnings: string[];
  violation?: string;
};

export const createClient = (state: unknown = {}): Client => ({ status: "idle", messages: [], toolCalls: [], state, steps: [], open: new Set(), warnings: [] });

type Op = { op: string; path: string; value?: unknown };
const parse = (path: string) => path.split("/").slice(1).map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));

// ponytail: add, replace and remove only; full RFC 6902 is challenge 2.
export function applyPatchLite(doc: unknown, ops: Op[]): unknown {
  const root = structuredClone(doc) as Record<string, unknown>;
  for (const o of ops) {
    const keys = parse(o.path);
    const last = keys.pop()!;
    let at: any = root;
    for (const k of keys) {
      if (at === null || typeof at !== "object" || !(k in at)) throw new Error(`no path ${o.path}`);
      at = at[k];
    }
    if (Array.isArray(at)) {
      const i = last === "-" ? at.length : Number(last);
      if (o.op === "add") at.splice(i, 0, o.value);
      else if (o.op === "replace" && i < at.length) at[i] = o.value;
      else if (o.op === "remove" && i < at.length) at.splice(i, 1);
      else throw new Error(`cannot ${o.op} ${o.path}`);
    } else if (o.op === "add" || (o.op === "replace" && last in at)) at[last] = o.value;
    else if (o.op === "remove" && last in at) delete at[last];
    else throw new Error(`cannot ${o.op} ${o.path}`);
  }
  return root;
}

const REQUIRED: Record<string, string[]> = {
  RUN_STARTED: ["threadId", "runId"],
  RUN_FINISHED: ["threadId", "runId"],
  RUN_ERROR: ["message"],
  STEP_STARTED: ["stepName"],
  STEP_FINISHED: ["stepName"],
  TEXT_MESSAGE_START: ["messageId"],
  TEXT_MESSAGE_CONTENT: ["messageId", "delta"],
  TEXT_MESSAGE_END: ["messageId"],
  TOOL_CALL_START: ["toolCallId", "toolCallName"],
  TOOL_CALL_ARGS: ["toolCallId", "delta"],
  TOOL_CALL_END: ["toolCallId"],
  TOOL_CALL_RESULT: ["messageId", "toolCallId", "content"],
};

export function apply(c: Client, e: Ev): Client {
  if (c.status === "rejected") return c;
  const reject = (why: string) => {
    c.status = "rejected";
    c.violation = why;
    return c;
  };
  if (!EVENT_TYPES.has(e.type)) {
    c.warnings.push(`dropped unknown event ${e.type}`);
    return c;
  }
  for (const f of REQUIRED[e.type] ?? []) if (typeof e[f] !== "string") return reject(`${e.type}.${f} must be a string`);
  const running = c.status === "running";
  if (e.type === "RUN_STARTED") {
    if (running) return reject("RUN_STARTED while a run is active");
    c.status = "running";
    c.steps = [];
    c.open.clear();
    return c;
  }
  if (e.type === "RUN_ERROR") {
    if (c.status === "failed") return reject("event after RUN_ERROR");
    c.status = "failed";
    c.open.clear();
    return c;
  }
  if (!running) return reject(`${e.type} outside an active run`);
  const key = (kind: string, id: unknown) => `${kind}:${id}`;
  const msg = (id: string) => c.messages.find((m) => m.id === id);
  const call = (id: string) => c.toolCalls.find((t) => t.id === id);
  switch (e.type) {
    case "RUN_FINISHED": {
      if (c.open.size) return reject(`RUN_FINISHED with ${[...c.open].join(", ")} still open`);
      const type = (e.outcome as { type?: string } | undefined)?.type;
      c.status = type === "interrupt" ? "interrupted" : type === "cancelled" ? "cancelled" : "succeeded";
      return c;
    }
    case "STEP_STARTED":
    case "STEP_FINISHED": {
      const k = key("step", e.stepName);
      if ((e.type === "STEP_STARTED") === c.open.has(k)) return reject(`${e.type} ${e.stepName}`);
      if (e.type === "STEP_STARTED") {
        c.open.add(k);
        c.steps.push(e.stepName as string);
      } else c.open.delete(k);
      return c;
    }
    case "TEXT_MESSAGE_START":
    case "TOOL_CALL_START": {
      const k = e.type === "TOOL_CALL_START" ? key("tool", e.toolCallId) : key("message", e.messageId);
      if (c.open.has(k)) return reject(`${e.type} for open ${k}`);
      c.open.add(k);
      if (e.type === "TEXT_MESSAGE_START" && !msg(e.messageId as string)) c.messages.push({ id: e.messageId as string, role: (e.role as string) ?? "assistant", content: "" });
      if (e.type === "TOOL_CALL_START" && !call(e.toolCallId as string)) c.toolCalls.push({ id: e.toolCallId as string, name: e.toolCallName as string, args: "", ...(e.parentMessageId ? { parentMessageId: e.parentMessageId as string } : {}) });
      return c;
    }
    case "TEXT_MESSAGE_CONTENT":
    case "TEXT_MESSAGE_END":
    case "TOOL_CALL_ARGS":
    case "TOOL_CALL_END": {
      const tool = e.type.startsWith("TOOL");
      const k = tool ? key("tool", e.toolCallId) : key("message", e.messageId);
      if (!c.open.has(k)) return reject(`${e.type} for ${k}, which is not open`);
      if (e.type === "TEXT_MESSAGE_CONTENT") msg(e.messageId as string)!.content += e.delta as string;
      else if (e.type === "TOOL_CALL_ARGS") call(e.toolCallId as string)!.args += e.delta as string;
      else c.open.delete(k);
      return c;
    }
    case "TOOL_CALL_RESULT": {
      const t = call(e.toolCallId as string);
      if (t) t.result = e.content as string;
      c.messages.push({ id: e.messageId as string, role: "tool", content: e.content as string });
      return c;
    }
    case "STATE_SNAPSHOT":
      c.state = structuredClone(e.snapshot);
      return c;
    case "STATE_DELTA":
      try {
        c.state = applyPatchLite(c.state, e.delta as Op[]);
      } catch (err) {
        c.warnings.push(`STATE_DELTA not applied: ${(err as Error).message}`);
      }
      return c;
    case "MESSAGES_SNAPSHOT": {
      const incoming = e.messages as Message[];
      const ids = new Set(incoming.map((m) => m.id));
      c.messages = c.messages.filter((m) => ids.has(m.id)).map((m) => ({ ...incoming.find((x) => x.id === m.id)! }));
      for (const m of incoming) if (!c.messages.some((x) => x.id === m.id)) c.messages.push({ ...m });
      return c;
    }
    default:
      if (e.type.endsWith("_CHUNK")) return reject(`${e.type} must be expanded before it reaches the reducer`);
      return c;
  }
}

export const finish = (c: Client): Client => (c.status === "running" ? { ...c, status: "truncated" } : c);
export const run = (events: Ev[], state: unknown = {}) => finish(events.reduce(apply, createClient(state)));

const say = (rng: Rng, words: number) => Array.from({ length: words }, () => ["the", "plan", "search", "found", "three", "sources", "and", "a", "draft", "cites", "them"][rng.int(0, 10)]!).join(" ") + ". ";
const stream = (rng: Rng, id: string, text: string): Ev[] => text.match(/.{1,6}/gs)!.map((delta) => ({ type: "TEXT_MESSAGE_CONTENT", messageId: id, delta }));

export function agentRun(rng: Rng, threadId = "thr-1", runId = "run-1"): Ev[] {
  const intro = stream(rng, "msg-1", say(rng, 14));
  const args = JSON.stringify({ query: "streaming markdown parsers", limit: 3 }).match(/.{1,5}/g)!.map((delta) => ({ type: "TOOL_CALL_ARGS", toolCallId: "call-1", delta }));
  const half = Math.floor(intro.length / 2);
  return [
    { type: "RUN_STARTED", threadId, runId },
    { type: "STEP_STARTED", stepName: "research" },
    { type: "STATE_DELTA", delta: [{ op: "add", path: "/plan", value: ["search", "draft", "cite"] }, { op: "add", path: "/done", value: 0 }] },
    { type: "TEXT_MESSAGE_START", messageId: "msg-1", role: "assistant" },
    ...intro.slice(0, half),
    { type: "TOOL_CALL_START", toolCallId: "call-1", toolCallName: "search", parentMessageId: "msg-1" },
    ...args.slice(0, 4),
    ...intro.slice(half),
    ...args.slice(4),
    { type: "TOOL_CALL_END", toolCallId: "call-1" },
    { type: "TEXT_MESSAGE_END", messageId: "msg-1" },
    { type: "TOOL_CALL_RESULT", messageId: "msg-2", toolCallId: "call-1", content: "3 results: MDN streams, Chrome render guide, CommonMark spec" },
    { type: "STATE_DELTA", delta: [{ op: "replace", path: "/done", value: 1 }] },
    { type: "STEP_FINISHED", stepName: "research" },
    { type: "STEP_STARTED", stepName: "answer" },
    { type: "TEXT_MESSAGE_START", messageId: "msg-3", role: "assistant" },
    ...stream(rng, "msg-3", say(rng, 40) + say(rng, 30)),
    { type: "TEXT_MESSAGE_END", messageId: "msg-3" },
    { type: "STATE_DELTA", delta: [{ op: "replace", path: "/done", value: 3 }] },
    { type: "STEP_FINISHED", stepName: "answer" },
    { type: "RUN_FINISHED", threadId, runId },
  ];
}

// A typical hand-rolled reducer: text goes to the newest bubble, tool calls become bubbles, no lifecycle.
export function bespoke(events: Ev[]): { status: string; bubbles: { kind: string; text: string }[] } {
  const out = { status: "running", bubbles: [] as { kind: string; text: string }[] };
  for (const e of events) {
    switch (e.type) {
      case "TEXT_MESSAGE_START":
        out.bubbles.push({ kind: "assistant", text: "" });
        break;
      case "TEXT_MESSAGE_CONTENT":
      case "TOOL_CALL_ARGS":
        out.bubbles[out.bubbles.length - 1]!.text += String(e.delta);
        break;
      case "TOOL_CALL_START":
        out.bubbles.push({ kind: `tool ${e.toolCallName}`, text: "" });
        break;
      case "TOOL_CALL_RESULT":
        out.bubbles.push({ kind: "tool result", text: String(e.content) });
        break;
      case "RUN_FINISHED":
        out.status = "done";
        break;
    }
  }
  return out;
}

export function restreamHistory(c: Client, runId: string): Ev[] {
  const ev: Ev[] = [{ type: "RUN_STARTED", threadId: "thr-1", runId }];
  for (const m of c.messages.filter((x) => x.role !== "tool")) ev.push({ type: "TEXT_MESSAGE_START", messageId: m.id, role: m.role }, { type: "TEXT_MESSAGE_CONTENT", messageId: m.id, delta: m.content }, { type: "TEXT_MESSAGE_END", messageId: m.id });
  return [...ev, { type: "RUN_FINISHED", threadId: "thr-1", runId }];
}

export function snapshotHistory(c: Client, runId: string): Ev[] {
  return [
    { type: "RUN_STARTED", threadId: "thr-1", runId },
    { type: "MESSAGES_SNAPSHOT", messages: c.messages.map((m) => ({ ...m })) },
    { type: "STATE_SNAPSHOT", snapshot: structuredClone(c.state) },
    { type: "RUN_FINISHED", threadId: "thr-1", runId },
  ];
}

const STANDS_ASIDE = new Set(["RAW", "ACTIVITY_SNAPSHOT", "ACTIVITY_DELTA", "REASONING_ENCRYPTED_VALUE", "SUBAGENT_STARTED", "SUBAGENT_FINISHED", "SUBAGENT_ERROR"]);

// ponytail: one lane; subagent lanes need attribution (spec: Closing a chunk stream).
export function expandChunks(events: Ev[]): Ev[] {
  const out: Ev[] = [];
  let open: { kind: "text" | "tool"; id: string; role?: string; name?: string; parent?: unknown } | null = null;
  const close = () => {
    if (open) out.push(open.kind === "text" ? { type: "TEXT_MESSAGE_END", messageId: open.id } : { type: "TOOL_CALL_END", toolCallId: open.id });
    open = null;
  };
  for (const e of events) {
    const kind = e.type === "TEXT_MESSAGE_CHUNK" ? "text" : e.type === "TOOL_CALL_CHUNK" ? "tool" : null;
    if (!kind) {
      if (!STANDS_ASIDE.has(e.type)) close();
      out.push(e);
      continue;
    }
    const id = (kind === "text" ? e.messageId : e.toolCallId) as string | undefined;
    const current = open as { kind: string; id: string; role?: string; name?: string; parent?: unknown } | null;
    if (!current || current.kind !== kind || (id !== undefined && id !== current.id)) {
      close();
      if (kind === "text") {
        if (typeof id !== "string") throw new Error("first TEXT_MESSAGE_CHUNK needs a messageId");
        open = { kind, id, role: (e.role as string) ?? "assistant" };
        out.push({ type: "TEXT_MESSAGE_START", messageId: id, role: open.role });
      } else {
        if (typeof id !== "string" || typeof e.toolCallName !== "string") throw new Error("first TOOL_CALL_CHUNK needs a toolCallId and a toolCallName");
        open = { kind, id, name: e.toolCallName, parent: e.parentMessageId };
        out.push({ type: "TOOL_CALL_START", toolCallId: id, toolCallName: e.toolCallName, ...(e.parentMessageId !== undefined ? { parentMessageId: e.parentMessageId } : {}) });
      }
    } else if (
      (kind === "text" && e.role !== undefined && e.role !== current.role) ||
      (kind === "tool" && ((e.toolCallName !== undefined && e.toolCallName !== current.name) || (e.parentMessageId !== undefined && e.parentMessageId !== current.parent)))
    ) {
      throw new Error(`conflicting repeat on ${e.type} for ${current.id}`);
    }
    const o = open!;
    if (e.delta !== undefined) out.push(kind === "text" ? { type: "TEXT_MESSAGE_CONTENT", messageId: o.id, delta: e.delta } : { type: "TOOL_CALL_ARGS", toolCallId: o.id, delta: e.delta });
  }
  return out;
}

type PatchOp = { op: string; path: string; from?: string; value?: unknown };

function pointer(path: string): string[] {
  if (path === "") return [];
  if (!path.startsWith("/")) throw new Error(`bad pointer ${path}`);
  return path.slice(1).split("/").map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
}

function index(arr: unknown[], key: string, adding: boolean): number {
  if (adding && key === "-") return arr.length;
  if (!/^(0|[1-9]\d*)$/.test(key)) throw new Error(`bad array index ${key}`);
  const i = Number(key);
  if (i > arr.length || (!adding && i === arr.length)) throw new Error(`index ${i} out of range`);
  return i;
}

function get(doc: unknown, keys: string[]): unknown {
  let at: any = doc;
  for (const k of keys) {
    if (Array.isArray(at)) at = at[index(at, k, false)];
    else if (at !== null && typeof at === "object" && Object.prototype.hasOwnProperty.call(at, k)) at = at[k];
    else throw new Error(`no value at /${keys.join("/")}`);
  }
  return at;
}

const equal = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && equal((a as any)[k], (b as any)[k]));
};

export function applyPatch(doc: unknown, ops: PatchOp[]): unknown {
  let root = structuredClone(doc);
  const add = (keys: string[], value: unknown) => {
    if (!keys.length) return void (root = value);
    const parent: any = get(root, keys.slice(0, -1));
    const last = keys[keys.length - 1]!;
    if (Array.isArray(parent)) parent.splice(index(parent, last, true), 0, value);
    else if (parent !== null && typeof parent === "object") parent[last] = value;
    else throw new Error("parent is not a container");
  };
  const remove = (keys: string[]) => {
    if (!keys.length) throw new Error("cannot remove the root");
    const parent: any = get(root, keys.slice(0, -1));
    const last = keys[keys.length - 1]!;
    const value = get(root, keys);
    if (Array.isArray(parent)) parent.splice(index(parent, last, false), 1);
    else delete parent[last];
    return value;
  };
  for (const o of ops) {
    const keys = pointer(o.path);
    switch (o.op) {
      case "add":
        add(keys, structuredClone(o.value));
        break;
      case "remove":
        remove(keys);
        break;
      case "replace":
        if (keys.length) {
          get(root, keys);
          remove(keys);
        }
        add(keys, structuredClone(o.value));
        break;
      case "move": {
        const from = pointer(o.from ?? "");
        if (o.path !== o.from && (o.path + "/").startsWith((o.from ?? "") + "/")) throw new Error("cannot move a value into itself");
        add(keys, remove(from));
        break;
      }
      case "copy":
        add(keys, structuredClone(get(root, pointer(o.from ?? ""))));
        break;
      case "test":
        if (!equal(get(root, keys), o.value)) throw new Error(`test failed at ${o.path}`);
        break;
      default:
        throw new Error(`unknown op ${o.op}`);
    }
  }
  return root;
}
