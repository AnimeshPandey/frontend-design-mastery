export type Call = { tool: string; args: Record<string, unknown> };
export type Reply = { text: string } | Call;

export type Event =
  | { type: "asked"; text: string }
  | { type: "model"; reply: Reply }
  | { type: "approval"; call: number; ok: boolean }
  | { type: "started"; call: number }
  | { type: "finished"; call: number; output: string };

export interface Log {
  read(): Event[];
  /** Adds the event only if the log still holds `seen` events. False means someone else wrote first. */
  append(event: Event, seen: number): boolean;
}

export function memoryLog(events: Event[] = []): Log {
  return {
    read: () => structuredClone(events),
    append: (event, seen) => {
      if (events.length !== seen) return false;
      events.push(structuredClone(event));
      return true;
    },
  };
}

export type Tool = {
  needsApproval?: boolean;
  /** `key` is the same every time this call is tried, so the far side can ignore a repeat. */
  run: (args: Record<string, unknown>, key: string) => string;
};

export type Status =
  | { state: "done"; text: string }
  | { state: "waiting"; call: number; tool: string; args: Record<string, unknown> }
  | { state: "overtaken" }
  | { state: "too_long" };

export type Options = {
  id: string;
  log: Log;
  model: (history: Event[]) => Reply;
  tools: Record<string, Tool>;
  maxCalls?: number;
};

export function createDurableAgentRuns({ id, log, model, tools, maxCalls = 8 }: Options) {
  // Where the run stands, worked out from the log and nothing else.
  const position = (events: Event[]) => {
    const replies = events.flatMap((event) => (event.type === "model" ? [event.reply] : []));
    const call = replies.length;
    const has = (type: "started" | "finished") => events.some((event) => event.type === type && event.call === call);
    const approval = events.find((event) => event.type === "approval" && event.call === call);
    return { call, reply: replies.at(-1), started: has("started"), finished: has("finished"), approval };
  };

  function resume(): Status {
    for (;;) {
      const events = log.read();
      const { call, reply, started, finished, approval } = position(events);
      const write = (event: Event) => log.append(event, events.length);

      if (reply && "text" in reply) return { state: "done", text: reply.text };

      if (!reply || finished) {
        if (call >= maxCalls) return { state: "too_long" };
        // The only place the model is asked. Its answer is recorded before anything acts on it.
        if (!write({ type: "model", reply: model(events) })) return { state: "overtaken" };
        continue;
      }

      const tool = Object.hasOwn(tools, reply.tool) ? tools[reply.tool] : undefined;
      if (!tool) {
        if (!write({ type: "finished", call, output: `no tool named ${reply.tool}` })) return { state: "overtaken" };
        continue;
      }
      if (tool.needsApproval && approval?.type !== "approval") {
        return { state: "waiting", call, tool: reply.tool, args: reply.args };
      }
      if (approval?.type === "approval" && !approval.ok) {
        if (!write({ type: "finished", call, output: "a person said no" })) return { state: "overtaken" };
        continue;
      }
      if (!started) {
        if (!write({ type: "started", call })) return { state: "overtaken" };
        continue;
      }
      // Started and not finished: either this is the first try, or a try died. The key makes both safe.
      const output = tool.run(reply.args, `${id}:${call}`);
      if (!write({ type: "finished", call, output })) return { state: "overtaken" };
    }
  }

  return {
    resume,
    /** Records a decision, only for a call that is waiting for one. A call that has started is past refusing. */
    decide(call: number, ok: boolean): boolean {
      const events = log.read();
      const now = position(events);
      if (now.call !== call || now.started || now.finished || now.approval || !now.reply || "text" in now.reply) return false;
      if (!Object.hasOwn(tools, now.reply.tool) || !tools[now.reply.tool]!.needsApproval) return false;
      return log.append({ type: "approval", call, ok }, events.length);
    },
  };
}

/** Challenge 1. A last line with no newline was cut off by a crash. Damage anywhere else throws. */
export function parseLog(text: string): Event[] {
  const lines = text.split("\n");
  lines.pop(); // empty after a final newline, torn otherwise
  return lines.map((line) => JSON.parse(line) as Event);
}

/** Challenge 2. The same tool with the same arguments, `limit` replies in a row. */
export function isLooping(events: Event[], limit: number): boolean {
  const stable = (value: unknown): string =>
    JSON.stringify(value, (_, item: unknown) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
        : item,
    );
  const latest = events.flatMap((event) => (event.type === "model" ? [event.reply] : [])).slice(-limit);
  return latest.length === limit && latest.every((reply) => "tool" in reply && stable(reply) === stable(latest[0]));
}
