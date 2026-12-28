// An AG-UI style server: a run turns steps into ordered events, a log keeps them and each
// connection reads the log. Reading again never runs the agent again.

export type Interrupt = { id: string; reason: string; message?: string; toolCallId?: string };

export type AgentEvent =
  | { type: "RUN_STARTED"; threadId: string; runId: string }
  | { type: "TEXT_MESSAGE_START"; messageId: string; role: "assistant" }
  | { type: "TEXT_MESSAGE_CONTENT"; messageId: string; delta: string }
  | { type: "TEXT_MESSAGE_END"; messageId: string }
  | { type: "TOOL_CALL_START"; toolCallId: string; toolCallName: string }
  | { type: "TOOL_CALL_ARGS"; toolCallId: string; delta: string }
  | { type: "TOOL_CALL_END"; toolCallId: string }
  | { type: "TOOL_CALL_RESULT"; messageId: string; toolCallId: string; content: string }
  | { type: "RUN_FINISHED"; threadId: string; runId: string; outcome: { type: "success" } | { type: "interrupt"; interrupts: Interrupt[] } }
  | { type: "RUN_ERROR"; message: string; code: "cancelled" | "failed" };

export type Step =
  | { kind: "text"; text: string }
  | { kind: "tool"; id: string; name: string; args: unknown; call: (signal?: AbortSignal) => Promise<string> }
  | { kind: "ask"; interrupt: Interrupt };

export const isTerminal = (event: AgentEvent): boolean => event.type === "RUN_FINISHED" || event.type === "RUN_ERROR";

// Waits for the work or for the stop, whichever comes first. The work itself only ends if it watches the signal.
function untilStopped<T>(work: T | Promise<T>, signal?: AbortSignal): Promise<T> {
  const pending = Promise.resolve(work);
  if (!signal) return pending;
  return new Promise<T>((resolve, reject) => {
    const stop = (): void => reject(signal.reason);
    if (signal.aborted) {
      pending.catch(() => {});
      return stop();
    }
    signal.addEventListener("abort", stop, { once: true });
    pending.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

export async function* run(
  ids: { threadId: string; runId: string },
  steps: Iterable<Step> | AsyncIterable<Step>,
  signal?: AbortSignal,
  onError: (error: unknown, runId: string) => void = () => {},
): AsyncGenerator<AgentEvent> {
  let open: string | null = null;
  let count = 0;
  const nextId = (): string => `${ids.runId}-m${++count}`;
  const close = function* (): Generator<AgentEvent> {
    if (open === null) return;
    yield { type: "TEXT_MESSAGE_END", messageId: open };
    open = null;
  };

  const source = Symbol.asyncIterator in steps ? steps[Symbol.asyncIterator]() : steps[Symbol.iterator]();

  yield { type: "RUN_STARTED", ...ids };
  try {
    for (;;) {
      signal?.throwIfAborted(); // before asking for more, so a stopped model is not asked again
      const next = await untilStopped<IteratorResult<Step>>(source.next(), signal);
      if (next.done) break;
      const step = next.value;
      if (step.kind === "text") {
        if (step.text === "") continue; // nothing to add, so nothing to send
        if (open === null) {
          open = nextId();
          yield { type: "TEXT_MESSAGE_START", messageId: open, role: "assistant" };
        }
        yield { type: "TEXT_MESSAGE_CONTENT", messageId: open, delta: step.text };
      } else if (step.kind === "tool") {
        const delta = JSON.stringify(step.args ?? {}); // may throw, so before the call is opened
        yield* close();
        yield { type: "TOOL_CALL_START", toolCallId: step.id, toolCallName: step.name };
        yield { type: "TOOL_CALL_ARGS", toolCallId: step.id, delta };
        yield { type: "TOOL_CALL_END", toolCallId: step.id };
        signal?.throwIfAborted(); // the stop may have come while those events were being sent
        const content = await untilStopped(step.call(signal), signal);
        yield { type: "TOOL_CALL_RESULT", messageId: nextId(), toolCallId: step.id, content };
      } else {
        yield* close();
        yield { type: "RUN_FINISHED", ...ids, outcome: { type: "interrupt", interrupts: [step.interrupt] } };
        return;
      }
    }
    signal?.throwIfAborted();
    yield* close();
    yield { type: "RUN_FINISHED", ...ids, outcome: { type: "success" } };
  } catch (error) {
    onError(error, ids.runId); // the detail belongs in the server log, not on the user's screen
    yield* close();
    const cancelled = signal?.aborted === true;
    yield { type: "RUN_ERROR", message: cancelled ? "The run was stopped." : "The run failed.", code: cancelled ? "cancelled" : "failed" };
  } finally {
    // not awaited: a source that is stuck must not keep the run open
    Promise.resolve(source.return?.()).catch(() => {});
  }
}

export type Entry = { id: number; event: AgentEvent };

// Events are numbered from 1. A reader asks for everything after the last number it saw.
export class RunLog {
  private readonly events: AgentEvent[] = [];
  private waiting: Array<() => void> = [];
  private ended = false;

  add(event: AgentEvent): number {
    if (this.ended) throw new Error("the run has ended");
    this.events.push(event);
    this.ended = isTerminal(event);
    for (const wake of this.waiting.splice(0)) wake();
    return this.events.length;
  }

  async *after(last = 0): AsyncGenerator<Entry> {
    if (!Number.isInteger(last) || last < 0) throw new Error("the last id must be a whole number, 0 or more");
    if (last > this.events.length) throw new Error("that id has not been written");
    let next = last;
    for (;;) {
      while (next < this.events.length) {
        const event = this.events[next] as AgentEvent;
        next += 1;
        yield { id: next, event };
      }
      if (this.ended) return;
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    }
  }
}

// The agent writes to the log at its own speed, whether or not anyone is reading.
export async function record(events: AsyncIterable<AgentEvent>, log: RunLog): Promise<void> {
  for await (const event of events) log.add(event);
}

export const frame = ({ id, event }: Entry): string => `id: ${id}\ndata: ${JSON.stringify(event)}\n\n`;

// Reads the frames this server writes, and skips comment lines such as a heartbeat. It hands back the
// unfinished tail, because a network chunk can end anywhere.
export function readFrames(buffer: string): { entries: Entry[]; rest: string } {
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  const entries = parts.filter((part) => !part.startsWith(":")).map((part) => {
    const match = /^id: (\d+)\ndata: ([^\n]+)$/.exec(part);
    if (!match) throw new Error("not a frame this server writes");
    return { id: Number(match[1]), event: JSON.parse(match[2] as string) as AgentEvent };
  });
  return { entries, rest };
}

// What a screen relies on. Empty means the order is sound.
export function problems(events: AgentEvent[]): string[] {
  const found: string[] = [];
  const messages = new Set<string>();
  const calls = new Set<string>();
  const called = new Set<string>();
  const spoken = new Set<string>();
  let started = false;
  let ended = false;
  if (events.length === 0) return ["the run never started"];
  for (const event of events) {
    if (ended) found.push(`${event.type} after the run ended`);
    // A run that fails before it starts may send RUN_ERROR alone.
    if (!started && event.type !== "RUN_STARTED" && event.type !== "RUN_ERROR") found.push(`${event.type} before the run started`);
    if (event.type === "RUN_STARTED") {
      if (started) found.push("the run started twice");
      started = true;
    }
    if (event.type === "TEXT_MESSAGE_START") {
      if (spoken.has(event.messageId)) found.push(`message ${event.messageId} started twice`);
      spoken.add(event.messageId);
      messages.add(event.messageId);
    }
    if (event.type === "TEXT_MESSAGE_CONTENT") {
      if (!messages.has(event.messageId)) found.push(`text for ${event.messageId}, which is not open`);
    }
    if (event.type === "TEXT_MESSAGE_END" && !messages.delete(event.messageId)) found.push(`end of ${event.messageId}, which is not open`);
    if (event.type === "TOOL_CALL_START") {
      calls.add(event.toolCallId);
      called.add(event.toolCallId);
    }
    if (event.type === "TOOL_CALL_RESULT" && !called.has(event.toolCallId)) found.push(`result for ${event.toolCallId}, which was never called`);
    if (event.type === "TOOL_CALL_ARGS" && !calls.has(event.toolCallId)) found.push(`arguments for ${event.toolCallId}, which is not open`);
    if (event.type === "TOOL_CALL_END" && !calls.delete(event.toolCallId)) found.push(`end of ${event.toolCallId}, which is not open`);
    if (isTerminal(event)) for (const id of [...messages, ...calls]) found.push(`${id} was left open`);
    if (isTerminal(event)) ended = true;
  }
  if (started && !ended) found.push("the run never ended");
  return found;
}

export function coalesce(events: AgentEvent[]): AgentEvent[] {
  const out: AgentEvent[] = [];
  for (const event of events) {
    const last = out.at(-1);
    if (event.type === "TEXT_MESSAGE_CONTENT" && last?.type === "TEXT_MESSAGE_CONTENT" && last.messageId === event.messageId) {
      out[out.length - 1] = { ...last, delta: last.delta + event.delta };
    } else out.push(event);
  }
  return out;
}

export type Snapshot = {
  messages: Array<{ id: string; text: string }>;
  toolCalls: Array<{ id: string; name: string; args: string; result?: string }>;
  status: "running" | "done" | "waiting" | "failed";
};

export function snapshot(events: AgentEvent[]): Snapshot {
  const view: Snapshot = { messages: [], toolCalls: [], status: "running" };
  const call = (id: string) => view.toolCalls.find((c) => c.id === id);
  for (const event of events) {
    if (event.type === "TEXT_MESSAGE_START") view.messages.push({ id: event.messageId, text: "" });
    if (event.type === "TEXT_MESSAGE_CONTENT") {
      const message = view.messages.find((m) => m.id === event.messageId);
      if (message) message.text += event.delta;
    }
    if (event.type === "TOOL_CALL_START") view.toolCalls.push({ id: event.toolCallId, name: event.toolCallName, args: "" });
    if (event.type === "TOOL_CALL_ARGS") {
      const open = call(event.toolCallId);
      if (open) open.args += event.delta;
    }
    if (event.type === "TOOL_CALL_RESULT") {
      const done = call(event.toolCallId);
      if (done) done.result = event.content;
    }
    if (event.type === "RUN_FINISHED") view.status = event.outcome.type === "interrupt" ? "waiting" : "done";
    if (event.type === "RUN_ERROR") view.status = "failed";
  }
  return view;
}
