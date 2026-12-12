import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

type Entry = { kind: "step" | "signal"; name: string; value: unknown };
type Ctx = { step<T>(name: string, fn: () => T): T; waitFor(name: string): unknown };

const order = (calls: string[]) => (ctx: Ctx) => {
  const lead = ctx.step("find lead", () => (calls.push("find lead"), "acme"));
  const draft = ctx.step("draft email", () => (calls.push("draft email"), `hi ${lead}`));
  const ok = ctx.waitFor("approval");
  return ok ? ctx.step("send email", () => (calls.push("send email"), `sent: ${draft}`)) : "dropped";
};

describe("Challenge 1 — replay a run from its journal", () => {
  it("runs new steps, parks at a wait, and resumes without redoing finished steps", async () => {
    // @ts-expect-error challenge
    const { replay } = await import("./background-agents-and-durable-runs.js");
    const calls: string[] = [];
    const first = replay([], order(calls));
    expect(first).toEqual({
      status: "waiting",
      waitingFor: "approval",
      history: [
        { kind: "step", name: "find lead", value: "acme" },
        { kind: "step", name: "draft email", value: "hi acme" },
      ],
      ran: ["find lead", "draft email"],
    });
    expect(replay(first.history, order(calls))).toMatchObject({ status: "waiting", ran: [] });
    const done = replay(first.history, order(calls), { approval: true });
    expect(done).toEqual({
      status: "done",
      result: "sent: hi acme",
      history: [...first.history, { kind: "signal", name: "approval", value: true }, { kind: "step", name: "send email", value: "sent: hi acme" }],
      ran: ["send email"],
    });
    expect(calls).toEqual(["find lead", "draft email", "send email"]);
  });

  it("returns recorded values instead of recomputing them, and lets a failing step throw without recording it", async () => {
    // @ts-expect-error challenge
    const { replay } = await import("./background-agents-and-durable-runs.js");
    let n = 0;
    const roll = (ctx: Ctx) => ctx.step("roll", () => ++n);
    const h = replay([], roll).history;
    expect(replay(h, roll)).toMatchObject({ result: 1, ran: [] });
    const boom = (ctx: Ctx) => ctx.step("boom", () => {
      throw new Error("tool down");
    });
    expect(() => replay([], boom)).toThrow("tool down");
  });

  it("rejects a journal the code no longer matches", async () => {
    // @ts-expect-error challenge
    const { replay } = await import("./background-agents-and-durable-runs.js");
    const two = (ctx: Ctx) => (ctx.step("a", () => 1), ctx.step("b", () => 2));
    expect(() => replay([{ kind: "step", name: "b", value: 2 }], two)).toThrow(/non-deterministic/);
    expect(() => replay([{ kind: "signal", name: "a", value: 1 }], two)).toThrow(/non-deterministic/);
    const h = replay([], two).history;
    expect(() => replay([...h, { kind: "step", name: "c", value: 3 }], two)).toThrow(/non-deterministic/);
  });

  it("property: crashing anywhere and resuming gives the same journal, with every step run once", async () => {
    // @ts-expect-error challenge
    const { replay } = await import("./background-agents-and-durable-runs.js");
    const rng = mulberry32(110);
    for (let t = 0; t < 100; t++) {
      const steps = Array.from({ length: rng.int(1, 8) }, (_, i) => (rng.next() < 0.2 ? `wait ${i}` : `step ${i}`));
      const signals = Object.fromEntries(steps.filter((s) => s.startsWith("wait")).map((s) => [s, s.length]));
      const calls: string[] = [];
      const wf = (ctx: Ctx) => steps.map((s) => (s.startsWith("wait") ? ctx.waitFor(s) : ctx.step(s, () => (calls.push(s), s.toUpperCase()))));
      const clean = replay([], (ctx: Ctx) => steps.map((s) => (s.startsWith("wait") ? ctx.waitFor(s) : ctx.step(s, () => s.toUpperCase()))), signals);
      let history: Entry[] = [];
      for (let guard = 0; guard < 20; guard++) {
        const r = replay(history, wf, signals);
        history = r.history.slice(0, r.status === "done" && rng.next() < 0.5 ? r.history.length : rng.int(history.length, r.history.length));
        if (history.length === clean.history.length) break;
      }
      expect(replay(history, wf, signals)).toMatchObject({ status: "done", history: clean.history, result: clean.result });
      expect(new Set(calls).size).toBe(steps.filter((s) => !s.startsWith("wait")).length);
    }
  });
});

describe("Challenge 2 — perform each side effect once per idempotency key", () => {
  it("performs a key once and returns the saved result on a retry, whatever the key order of the payload", async () => {
    // @ts-expect-error challenge
    const { effectsOnce } = await import("./background-agents-and-durable-runs.js");
    let sent = 0;
    const send = effectsOnce((p: { to: string; body: { subject: string; text: string } }) => `msg-${++sent}-${p.to}`, new Map());
    expect(send("run-7:send", { to: "a@acme.test", body: { subject: "Hi", text: "…" } })).toBe("msg-1-a@acme.test");
    expect(send("run-7:send", { body: { text: "…", subject: "Hi" }, to: "a@acme.test" })).toBe("msg-1-a@acme.test");
    expect(send("run-8:send", { to: "b@acme.test", body: { subject: "Hi", text: "…" } })).toBe("msg-2-b@acme.test");
    expect(sent).toBe(2);
  });

  it("rejects a key reused with another payload or still in progress, and lets a failed effect be retried", async () => {
    // @ts-expect-error challenge
    const { effectsOnce } = await import("./background-agents-and-durable-runs.js");
    const store = new Map<string, unknown>();
    let tries = 0;
    const pay = effectsOnce((amount: number) => {
      if (++tries === 1) throw new Error("bank timeout");
      return `paid ${amount}`;
    }, store);
    expect(() => pay("inv-1", 40)).toThrow("bank timeout");
    expect(store.has("inv-1")).toBe(false);
    expect(pay("inv-1", 40)).toBe("paid 40");
    expect(() => pay("inv-1", 41)).toThrow(/reused/);
    store.set("inv-2", { payload: "40", state: "started" });
    expect(() => pay("inv-2", 40)).toThrow(/in progress/);
    expect(() => pay("", 1)).toThrow(RangeError);
    expect(() => pay("k".repeat(256), 1)).toThrow(RangeError);
    expect(tries).toBe(2);
  });
});
