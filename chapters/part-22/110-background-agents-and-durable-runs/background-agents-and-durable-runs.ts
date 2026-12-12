import type { Rng } from "../../../lib/rng.js";

export type Step = { seconds: number; effect: boolean };
export type AgentRun = Step[];

// 15% of steps have a side effect: an email, a ticket, a payment.
export function agentRuns(rng: Rng, n: number): AgentRun[] {
  return Array.from({ length: n }, () => Array.from({ length: rng.int(10, 80) }, () => ({ seconds: rng.int(2, 30), effect: rng.next() < 0.15 })));
}

export const CRASH_EVERY = 3_600;

export const RECOVER = [
  { how: "keep the run in memory; a crash ends it", resume: "none", dedupe: false },
  { how: "retry the whole run from the start", resume: "start", dedupe: false },
  { how: "save a checkpoint after each step", resume: "step", dedupe: false },
  { how: "journal each step; effects carry an idempotency key", resume: "step", dedupe: true },
] as const;
export type Recover = (typeof RECOVER)[number];

// ponytail: crashes are a Poisson process per run; real ones cluster around deploys.
export function recover(rng: Rng, rs: AgentRun[], r: Recover) {
  let finished = 0;
  let redone = 0;
  let twice = 0;
  let halfDone = 0;
  for (const run of rs) {
    let next = -Math.log(1 - rng.next()) * CRASH_EVERY;
    let t = 0;
    let i = 0;
    let effectsDone = 0;
    let failed = false;
    const done = new Set<number>();
    while (i < run.length) {
      const s = run[i]!;
      if (t + s.seconds <= next) {
        t += s.seconds;
        if (s.effect) {
          if (done.has(i) && !r.dedupe) twice++;
          done.add(i);
          effectsDone++;
        }
        i++;
        continue;
      }
      const into = next - t;
      t = next;
      next = t - Math.log(1 - rng.next()) * CRASH_EVERY;
      if (r.resume === "none") {
        failed = true;
        break;
      }
      // a crash in the second half of an effect step lands after the effect, before the checkpoint
      if (s.effect && into > s.seconds / 2) {
        if (done.has(i) && !r.dedupe) twice++;
        done.add(i);
      }
      redone += into;
      if (r.resume === "start") {
        for (let j = 0; j < i; j++) redone += run[j]!.seconds;
        i = 0;
      }
    }
    if (failed) {
      if (effectsDone > 0) halfDone++;
    } else finished++;
  }
  return { finished: finished / rs.length, redonePer1000: (redone / 60 / rs.length) * 1_000, twicePer1000: (twice / rs.length) * 1_000, halfDonePer1000: (halfDone / rs.length) * 1_000 };
}

// 30% of runs need an approval; people answer within 10 minutes half the time, within 8 hours 30%, else in 1-3 days.
export function approvals(rng: Rng, n: number): number[] {
  return Array.from({ length: n }, () => {
    if (rng.next() >= 0.3) return -1;
    const r = rng.next();
    return r < 0.5 ? rng.int(1, 10) * 60 : r < 0.8 ? rng.int(11, 480) * 60 : rng.int(1, 3) * 86_400;
  });
}

export const WAIT = [
  { how: "hold the worker; give up after 1 hour", hold: true, timeout: 3_600, notify: false },
  { how: "hold the worker until the answer comes", hold: true, timeout: Infinity, notify: false },
  { how: "park the run; resume when the answer comes", hold: false, timeout: Infinity, notify: false },
  { how: "park the run and notify the person", hold: false, timeout: Infinity, notify: true },
] as const;
export type Wait = { how: string; hold: boolean; timeout: number; notify: boolean };

export const NOTIFY_SPEEDUP = 4;

export function wait(rng: Rng, as: number[], w: Wait) {
  let held = 0;
  let failed = 0;
  let waits = 0;
  const hours: number[] = [];
  for (const a of as) {
    if (a < 0) continue;
    waits++;
    const answer = w.notify ? a / NOTIFY_SPEEDUP : a;
    const waited = Math.min(answer, w.timeout);
    const crash = w.hold ? -Math.log(1 - rng.next()) * CRASH_EVERY : Infinity;
    if (w.hold) held += Math.min(waited, crash);
    if (answer > w.timeout || crash < waited) {
      failed++;
      continue;
    }
    hours.push(answer / 3_600);
  }
  hours.sort((x, y) => x - y);
  return { workerHoursPer1000: (held / 3_600 / as.length) * 1_000, failed, waits, medianHours: hours[Math.floor(hours.length / 2)] ?? 0 };
}

export type InFlight = { steps: number; parkedDays: number };

// When the deploy lands: 70% of runs are mid-flight, 30% are parked waiting for a person.
export function inFlight(rng: Rng, n: number): InFlight[] {
  return Array.from({ length: n }, () => ({ steps: rng.int(1, 80), parkedDays: rng.next() < 0.3 ? rng.int(1, 3) : 0 }));
}

export const DEPLOY = [
  { how: "resume from saved state on the new code", check: false, keepOld: false, branch: false },
  { how: "replay the history on the new code", check: true, keepOld: false, branch: false },
  { how: "branch on a version marker in the code", check: true, keepOld: false, branch: true },
  { how: "pin each run to the version it started on", check: true, keepOld: true, branch: false },
] as const;
export type Deploy = (typeof DEPLOY)[number];

export const DEPLOY_AT = 12;

// The deploy inserts a step at position `at`; runs already past it disagree with the new code.
export function deploy(fs: InFlight[], at: number, d: Deploy) {
  let failed = 0;
  let skipped = 0;
  let oldDays = 0;
  for (const f of fs) {
    if (f.steps > at && !d.branch && !d.keepOld) d.check ? failed++ : skipped++;
    oldDays = Math.max(oldDays, f.parkedDays);
  }
  return { failed, skipped, codeDays: d.branch ? oldDays : 0, workerDays: d.keepOld ? oldDays : 0 };
}

export type JournalEntry = { kind: "step" | "signal"; name: string; value: unknown };
export type RunContext = { step<T>(name: string, fn: () => T): T; waitFor(name: string): unknown };

const PARK = Symbol("park");

export function replay<R>(history: JournalEntry[], workflow: (ctx: RunContext) => R, signals: Record<string, unknown> = {}) {
  const out = [...history];
  const ran: string[] = [];
  let pos = 0;
  let waitingFor = "";
  const recorded = (kind: JournalEntry["kind"], name: string) => {
    const e = out[pos];
    if (!e) return undefined;
    if (e.kind !== kind || e.name !== name) throw new Error(`non-deterministic: journal has ${e.kind} "${e.name}" at ${pos}, code asked for ${kind} "${name}"`);
    pos++;
    return e;
  };
  const ctx: RunContext = {
    step<T>(name: string, fn: () => T): T {
      const e = recorded("step", name);
      if (e) return e.value as T;
      const value = fn();
      out.push({ kind: "step", name, value });
      ran.push(name);
      pos++;
      return value;
    },
    waitFor(name: string) {
      const e = recorded("signal", name);
      if (e) return e.value;
      if (!Object.hasOwn(signals, name)) {
        waitingFor = name;
        throw PARK;
      }
      out.push({ kind: "signal", name, value: signals[name] });
      pos++;
      return signals[name];
    },
  };
  let result: R;
  try {
    result = workflow(ctx);
  } catch (e) {
    if (e === PARK) return { status: "waiting" as const, waitingFor, history: out, ran };
    throw e;
  }
  if (pos < out.length) throw new Error(`non-deterministic: the code finished with ${out.length - pos} journal entries left`);
  return { status: "done" as const, result, history: out, ran };
}

const canonical = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(canonical).join(",")}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`
  : JSON.stringify(v);

export type EffectRecord<R> = { payload: string; state: "started" | "done"; result?: R };

export function effectsOnce<P, R>(perform: (payload: P) => R, store: Map<string, EffectRecord<R>>) {
  return (key: string, payload: P): R => {
    if (!key || key.length > 255) throw new RangeError("idempotency keys are 1-255 characters");
    const p = canonical(payload);
    const seen = store.get(key);
    if (seen) {
      if (seen.payload !== p) throw new Error(`idempotency key "${key}" reused with a different payload`);
      if (seen.state === "started") throw new Error(`idempotency key "${key}" is in progress`);
      return seen.result as R;
    }
    store.set(key, { payload: p, state: "started" });
    try {
      const result = perform(payload);
      store.set(key, { payload: p, state: "done", result });
      return result;
    } catch (e) {
      store.delete(key);
      throw e;
    }
  };
}
