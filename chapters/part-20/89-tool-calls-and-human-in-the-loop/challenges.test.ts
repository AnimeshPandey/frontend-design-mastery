import { describe, expect, it } from "vitest";

describe("Challenge 1 — parse a JSON prefix for preview", () => {
  it("keeps every complete value and the valid part of a cut one", async () => {
    // @ts-expect-error challenge
    const { parsePartialJson } = await import("./tool-calls-and-human-in-the-loop.js");
    expect(parsePartialJson("")).toBeUndefined();
    expect(parsePartialJson("  ")).toBeUndefined();
    expect(parsePartialJson('{"amount":1.')).toEqual({ amount: 1 });
    expect(parsePartialJson('{"amount":-')).toEqual({});
    expect(parsePartialJson('{"amount":2e')).toEqual({ amount: 2 });
    expect(parsePartialJson('{"amount":-0.5e-')).toEqual({ amount: -0.5 });
    expect(parsePartialJson('{"ok":tr')).toEqual({});
    expect(parsePartialJson("[true, nu")).toEqual([true]);
    expect(parsePartialJson('[false,null,true]')).toEqual([false, null, true]);
    expect(parsePartialJson('{"a":"x\\')).toEqual({ a: "x" });
    expect(parsePartialJson('{"a":"caf\\u00')).toEqual({ a: "caf" });
    expect(parsePartialJson('{"a":"caf\\u00e9 \\"ok\\"\\n')).toEqual({ a: 'café "ok"\n' });
    expect(parsePartialJson('{"a":{"b":[1,{"c":"d')).toEqual({ a: { b: [1, { c: "d" }] } });
    expect(parsePartialJson('{"a":1,"b')).toEqual({ a: 1 });
    expect(parsePartialJson('{ "a" : 1 , "b" : ')).toEqual({ a: 1 });
    expect(parsePartialJson('"ab')).toBe("ab");
    expect(parsePartialJson("12")).toBe(12);
  });

  it("agrees with JSON.parse on every complete document and never throws on a prefix of one", async () => {
    // @ts-expect-error challenge
    const { parsePartialJson } = await import("./tool-calls-and-human-in-the-loop.js");
    const docs = [{ orderId: "A-1", amount: 290.3, tags: ["late", "vip"], meta: { n: -1.5e3, ok: false, note: null } }, [1, [2, [3, "é\\\""]]], "plain", -0.25];
    for (const doc of docs) {
      const text = JSON.stringify(doc, null, 1);
      for (let i = 0; i <= text.length; i++) expect(() => parsePartialJson(text.slice(0, i))).not.toThrow();
      expect(parsePartialJson(text)).toEqual(JSON.parse(text));
    }
  });

  it("rejects text that is not the start of any JSON document", async () => {
    // @ts-expect-error challenge
    const { parsePartialJson } = await import("./tool-calls-and-human-in-the-loop.js");
    expect(() => parsePartialJson('{"a" 1}')).toThrow();
    expect(() => parsePartialJson("]")).toThrow();
    expect(() => parsePartialJson('{"a":1}}')).toThrow();
    expect(() => parsePartialJson("{a:1}")).toThrow();
    expect(() => parsePartialJson("[1,,2]")).toThrow();
  });
});

describe("Challenge 2 — check a resume list before the run starts", () => {
  const interrupts = [
    { id: "i1", reason: "approval", toolCallId: "call-1" },
    { id: "i2", reason: "approval", toolCallId: "call-2", expiresAt: "2026-12-11T10:00:00Z" },
    { id: "i3", reason: "missing value", expiresAt: "end of shift" },
  ];
  const now = "2026-12-11T12:00:00Z";

  it("accepts a list that answers or abandons every interrupt", async () => {
    // @ts-expect-error challenge
    const { checkResume } = await import("./tool-calls-and-human-in-the-loop.js");
    const entries = [
      { interruptId: "i1", status: "resolved", payload: { approved: true } },
      { interruptId: "i2", status: "cancelled" },
      { interruptId: "i3", status: "resolved", payload: "Leeds" },
    ];
    expect(checkResume(interrupts, entries, now)).toEqual({ errors: [], warnings: [] });
  });

  it("rejects omission, duplicates, late answers and malformed entries, and only warns about unknown ones", async () => {
    // @ts-expect-error challenge
    const { checkResume } = await import("./tool-calls-and-human-in-the-loop.js");
    const r = checkResume(
      interrupts,
      [
        { interruptId: "i1", status: "resolved", payload: { approved: true } },
        { interruptId: "i1", status: "cancelled" },
        { interruptId: "i2", status: "resolved", payload: { approved: true } },
        { interruptId: "i9", status: "resolved", payload: 1 },
      ],
      now,
    );
    expect(r.errors).toEqual([expect.stringMatching(/i1.*duplicate|duplicate.*i1/), expect.stringMatching(/i2.*expired|expired.*i2/), expect.stringMatching(/i3.*uncovered|uncovered.*i3/)]);
    expect(r.warnings).toEqual([expect.stringMatching(/i9/)]);
    expect(checkResume(interrupts.slice(0, 1), [{ interruptId: "i1", status: "approved" }], now).errors).toEqual([expect.stringMatching(/status/)]);
    expect(checkResume(interrupts.slice(0, 1), [{ interruptId: "i1", status: "resolved", payload: null }], now).errors).toEqual([expect.stringMatching(/payload/)]);
    expect(checkResume(interrupts.slice(1, 2), [{ interruptId: "i2", status: "resolved" }], "2026-12-11T09:59:59Z").errors).toEqual([]);
    expect(checkResume(interrupts.slice(1, 2), [{ interruptId: "i2", status: "resolved" }], "2026-12-11T10:00:00Z").errors).toEqual([expect.stringMatching(/expired/)]);
  });
});
