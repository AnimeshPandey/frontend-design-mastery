import { mulberry32 } from "../../../lib/rng.js";

/** How one run behaves. The model is a script, so every run is repeatable. */
export type Kind = "normal" | "loops" | "flaky tool" | "slow tool" | "user leaves";

export interface Run {
  kind: Kind;
  /** Tool calls the model needs before it can answer. */
  needed: number;
  /** When the person closes the page, in milliseconds. */
  leavesAt?: number;
}

export interface Limits {
  errorsToModel?: boolean;
  maxSteps?: number;
  maxInputTokens?: number;
  repeatLimit?: number;
  toolTimeoutMs?: number;
  cancelOnDisconnect?: boolean;
}

export type Outcome = "answered" | "stopped" | "failed" | "cancelled" | "runaway";

export interface Trace {
  outcome: Outcome;
  reason: string;
  steps: number;
  inputTokens: number;
  tokensAfterLeaving: number;
  ms: number;
}

export const COSTS = { basePrompt: 3_000, perStepHistory: 800, modelMs: 2_000, toolMs: 500, slowToolMs: 600_000 };

/** The simulation gives up here. A real unbounded loop would not. */
export const SIMULATION_CAP = 100;

export function runLoop(run: Run, limits: Limits): Trace {
  let ms = 0;
  let inputTokens = 0;
  let tokensAfterLeaving = 0;
  let steps = 0;
  let done = 0;
  let lastCall = "";
  let repeats = 0;
  const end = (outcome: Outcome, reason: string): Trace => ({ outcome, reason, steps, inputTokens, tokensAfterLeaving, ms });

  while (steps < SIMULATION_CAP) {
    if (limits.cancelOnDisconnect && run.leavesAt !== undefined && ms >= run.leavesAt) return end("cancelled", "user left");
    if (limits.maxSteps !== undefined && steps >= limits.maxSteps) return end("stopped", "step limit");
    // the whole history is sent again on every turn
    const turn = COSTS.basePrompt + steps * COSTS.perStepHistory;
    if (limits.maxInputTokens !== undefined && inputTokens + turn > limits.maxInputTokens) return end("stopped", "token budget");
    inputTokens += turn;
    if (run.leavesAt !== undefined && ms >= run.leavesAt) tokensAfterLeaving += turn;
    ms += COSTS.modelMs;
    steps += 1;

    if (run.kind !== "loops" && done >= run.needed) return end("answered", "model finished");

    const call = run.kind === "loops" ? "search(same words)" : `tool_${done}`;
    repeats = call === lastCall ? repeats + 1 : 1;
    lastCall = call;
    if (limits.repeatLimit !== undefined && repeats > limits.repeatLimit) return end("stopped", "same call repeated");

    let toolMs = COSTS.toolMs;
    let failed = run.kind === "flaky tool" && done === 0 && repeats === 1;
    if (run.kind === "slow tool" && done === 0) {
      toolMs = COSTS.slowToolMs;
      if (limits.toolTimeoutMs !== undefined && limits.toolTimeoutMs < toolMs) {
        toolMs = limits.toolTimeoutMs;
        failed = true;
      }
    }
    ms += toolMs;

    if (failed) {
      if (!limits.errorsToModel) return end("failed", "tool error ended the run");
      // the model sees the error: it retries a flaky tool and goes on without a slow one
      if (run.kind === "slow tool") done += 1;
      continue;
    }
    done += 1;
  }
  return end("runaway", "hit the simulation cap");
}

export const LOOPS: { how: string; limits: Limits }[] = [
  { how: "while the model asks for a tool", limits: {} },
  { how: "errors go back to the model, 12 steps", limits: { errorsToModel: true, maxSteps: 12 } },
  {
    how: "plus repeat check, timeout, budget, cancel",
    limits: { errorsToModel: true, maxSteps: 12, repeatLimit: 3, toolTimeoutMs: 10_000, maxInputTokens: 120_000, cancelOnDisconnect: true },
  },
];

/** An invented mix of traffic. */
export function traffic(seed: number, count: number): Run[] {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, () => {
    const roll = rng.next();
    const needed = rng.int(1, 5);
    if (roll < 0.03) return { kind: "loops", needed };
    if (roll < 0.09) return { kind: "flaky tool", needed };
    if (roll < 0.11) return { kind: "slow tool", needed };
    if (roll < 0.15) return { kind: "user leaves", needed: needed + 3, leavesAt: 4_000 };
    return { kind: "normal", needed };
  });
}

export function summarise(runs: Run[], limits: Limits) {
  const traces = runs.map((run) => ({ run, ...runLoop(run, limits) }));
  const present = traces.filter((t) => t.run.kind !== "user leaves");
  return {
    answered: present.filter((t) => t.outcome === "answered").length,
    present: present.length,
    runaway: traces.filter((t) => t.outcome === "runaway").length,
    inputTokens: traces.reduce((sum, t) => sum + t.inputTokens, 0),
    afterLeaving: traces.reduce((sum, t) => sum + t.tokensAfterLeaving, 0),
    longestSeconds: Math.max(...traces.map((t) => t.ms)) / 1_000,
  };
}

// Reference solutions for the challenges.

export interface Call {
  name: string;
  args: Record<string, unknown>;
}

const key = (call: Call) => `${call.name}:${JSON.stringify(Object.keys(call.args).sort().map((k) => [k, call.args[k]]))}`;

export function isRepeating(calls: Call[], limit: number): boolean {
  const last = calls.slice(-limit);
  return last.length === limit && last.every((call) => key(call) === key(last[0]!));
}

export function fitHistory<T extends { kind: string; tokens: number }>(messages: T[], budget: number): T[] {
  const out = messages.map((m) => ({ ...m }));
  let total = out.reduce((sum, m) => sum + m.tokens, 0);
  const newest = out.map((m) => m.kind).lastIndexOf("tool_result");
  for (let i = 0; i < out.length && total > budget; i++) {
    const message = out[i]!;
    if (message.kind !== "tool_result" || i === newest) continue;
    total -= message.tokens - 10;
    message.tokens = 10; // a short note that the result was removed
  }
  if (total > budget) throw new Error("cannot fit the history into the budget");
  return out;
}
