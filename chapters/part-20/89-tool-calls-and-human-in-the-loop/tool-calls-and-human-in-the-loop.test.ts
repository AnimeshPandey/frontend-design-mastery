import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { POLICIES, TOOLS, approvals, argDeltas, closeJsonLite, eagerAction, outcomeOf, pendingFromStream, runEvents, session } from "./tool-calls-and-human-in-the-loop.js";

describe("tool calls and human in the loop", () => {
  it("closes a JSON prefix for preview, dropping a key that has no value yet", () => {
    expect(closeJsonLite('{"orderId":"A-1')).toEqual({ orderId: "A-1" });
    expect(closeJsonLite('{"orderId":"A-1","amou')).toEqual({ orderId: "A-1" });
    expect(closeJsonLite('{"a":1,')).toEqual({ a: 1 });
    expect(closeJsonLite('{"a":["x","y')).toEqual({ a: ["x", "y"] });
    expect(closeJsonLite('{"a":"say \\"hi')).toEqual({ a: 'say "hi' });
    expect(closeJsonLite('{"a":1.')).toBeUndefined();
    expect(eagerAction(['{"orderId":"A-1","amount":2', '9.5}'], "issueRefund", { orderId: "A-1", amount: 29.5 })).toEqual({ acted: true, correct: false });
    expect(eagerAction(['{"orderId":"A-1","amount":29.5', "}"], "issueRefund", { orderId: "A-1", amount: 29.5 })).toEqual({ acted: true, correct: true });
  });

  it("counts prompts and unconsented irreversible calls per policy", () => {
    const calls = session(mulberry32(1)).flat();
    const irreversible = calls.filter((c) => TOOLS[c.name]!.risk === "irreversible").length;
    expect(approvals(calls, POLICIES["ask for none"]!)).toMatchObject({ prompts: 0, unconsented: irreversible });
    expect(approvals(calls, POLICIES["ask by risk"]!)).toMatchObject({ prompts: irreversible, unconsented: 0 });
    expect(approvals(calls, POLICIES["ask for every call"]!).prompts).toBe(calls.length);
  });

  it("property: pending calls are exactly the unanswered frontend calls, interrupts gate every irreversible call, and every prefix previews safely", () => {
    for (let seed = 0; seed < 30; seed++) {
      const rng = mulberry32(seed);
      for (const [i, calls] of session(rng, 20).entries()) {
        const events = runEvents(rng, calls, `run-${i}`, rng.next() < 0.5);
        const out = outcomeOf(events);
        const frontend = calls.filter((c) => TOOLS[c.name]!.where === "frontend").map((c) => c.id);
        const gated = calls.filter((c) => TOOLS[c.name]!.where === "agent" && TOOLS[c.name]!.risk === "irreversible").map((c) => c.id);
        expect(pendingFromStream(events)).toEqual(frontend);
        if (out.pendingToolCallIds) expect(out.pendingToolCallIds).toEqual(frontend);
        expect((out.interrupts ?? []).map((x) => x.toolCallId)).toEqual(gated);
        if (out.type === "success") expect(out.interrupts).toBeUndefined();
        for (const c of calls) {
          const chunks = argDeltas(events, c.id);
          expect(JSON.parse(chunks.join(""))).toEqual(c.args);
          let prefix = "";
          for (const d of chunks) {
            prefix += d;
            const v = closeJsonLite(prefix) as Record<string, unknown> | undefined;
            if (v !== undefined) expect(Object.keys(v)).toEqual(Object.keys(c.args).slice(0, Object.keys(v).length));
          }
        }
      }
    }
  });
});
