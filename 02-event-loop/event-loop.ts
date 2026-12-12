/**
 * Discrete event-loop model: sync work, microtasks, then macrotasks.
 * Microtask queues always drain before the next macrotask runs.
 */

export type ScriptOp =
  | { kind: "sync"; label: string }
  | { kind: "macrotask"; label: string; delayMs?: number }
  | { kind: "microtask"; label: string }
  | { kind: "promise"; label: string };

export type EventLoopResult = {
  order: string[];
  macrotaskCount: number;
  microtaskCount: number;
};

type Queued = {
  when: number;
  label: string;
  kind: "macro" | "micro";
  /** Nested ops scheduled when this job runs (optional). */
  nested?: ScriptOp[];
};

/**
 * Run a flat script as one initial task, then drain queues until empty.
 * `promise` and `microtask` both enqueue microtasks (Promise.then ≈ queueMicrotask).
 */
export function runEventLoopModel(script: ScriptOp[]): EventLoopResult {
  const order: string[] = [];
  const macros: Queued[] = [];
  const micros: Queued[] = [];
  let now = 0;
  let macroCount = 0;
  let microCount = 0;

  const enqueueMacro = (label: string, delayMs: number, nested?: ScriptOp[]) => {
    macros.push({ when: now + Math.max(0, delayMs), label, kind: "macro", nested });
    macroCount++;
  };
  const enqueueMicro = (label: string, nested?: ScriptOp[]) => {
    micros.push({ when: now, label, kind: "micro", nested });
    microCount++;
  };

  const applyOp = (op: ScriptOp) => {
    switch (op.kind) {
      case "sync":
        order.push(op.label);
        break;
      case "macrotask":
        enqueueMacro(op.label, op.delayMs ?? 0);
        break;
      case "microtask":
      case "promise":
        enqueueMicro(op.label);
        break;
    }
  };

  const drainMicrotasks = () => {
    while (micros.length > 0) {
      const job = micros.shift()!;
      order.push(job.label);
      for (const nested of job.nested ?? []) applyOp(nested);
    }
  };

  // Initial script task (one macrotask already "running").
  for (const op of script) applyOp(op);
  drainMicrotasks();

  while (macros.length > 0) {
    macros.sort((a, b) => a.when - b.when);
    const next = macros.shift()!;
    now = Math.max(now, next.when);
    order.push(next.label);
    for (const nested of next.nested ?? []) applyOp(nested);
    drainMicrotasks();
  }

  return { order, macrotaskCount: macroCount, microtaskCount: microCount };
}

/** Classic interview snippet: sync, Promise.then, setTimeout(0). */
export function classicOrder(): string[] {
  return runEventLoopModel([
    { kind: "sync", label: "sync" },
    { kind: "macrotask", label: "timeout-0", delayMs: 0 },
    { kind: "promise", label: "promise-then" },
  ]).order;
}

export const YIELDS = [
  { how: "one synchronous loop", kind: "sync" },
  { how: "await between chunks (microtasks)", kind: "micro" },
  { how: "setTimeout(0) between chunks", kind: "timeout" },
  { how: "MessageChannel between chunks", kind: "message" },
] as const;
export type Yield = (typeof YIELDS)[number];

export const FRAME_MS = 1000 / 60;

// Paint happens only between tasks; HTML clamps timers nested more than 5 deep to 4 ms.
export function chunked(chunks: number, chunkMs: number, y: Yield) {
  if (y.kind === "sync" || y.kind === "micro") {
    const t = chunks * chunkMs;
    return { totalMs: t, frames: 1, worstInputMs: t };
  }
  let t = 0;
  let frames = 0;
  let nextFrame = FRAME_MS;
  const paintIfDue = () => {
    if (t < nextFrame) return;
    frames++;
    nextFrame = (Math.floor(t / FRAME_MS) + 1) * FRAME_MS;
  };
  for (let i = 0; i < chunks; i++) {
    t += chunkMs;
    paintIfDue();
    if (i < chunks - 1 && y.kind === "timeout" && i > 5) {
      t += 4;
      paintIfDue();
    }
  }
  return { totalMs: Math.round(t), frames: frames + 1, worstInputMs: chunkMs };
}

export function compareMicrotaskApis(): string[] {
  return runEventLoopModel([
    { kind: "microtask", label: "queueMicrotask" },
    { kind: "promise", label: "promise-then" },
  ]).order;
}

export function runWithStarvationGuard(opts: { maxMicrotasks: number }): {
  starved: boolean;
  processed: number;
} {
  const queue: (() => void)[] = [];
  const reschedule = () => queue.push(reschedule);
  queue.push(reschedule);
  let processed = 0;
  while (queue.length > 0) {
    if (processed >= opts.maxMicrotasks) return { starved: true, processed };
    queue.shift()!();
    processed++;
  }
  return { starved: false, processed };
}
