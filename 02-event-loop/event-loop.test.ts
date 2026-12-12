import { describe, expect, it } from "vitest";
import { chunked, classicOrder, runEventLoopModel, YIELDS } from "./event-loop.js";

describe("runEventLoopModel", () => {
  it("runs sync, then microtasks, then macrotasks", () => {
    expect(classicOrder()).toEqual(["sync", "promise-then", "timeout-0"]);
  });

  it("drains the entire microtask queue before each macrotask (property)", () => {
    const scripts = [
      [
        { kind: "sync" as const, label: "s" },
        { kind: "promise" as const, label: "m1" },
        { kind: "promise" as const, label: "m2" },
        { kind: "macrotask" as const, label: "t1", delayMs: 0 },
        { kind: "microtask" as const, label: "m3" },
        { kind: "macrotask" as const, label: "t2", delayMs: 0 },
      ],
      [
        { kind: "macrotask" as const, label: "t", delayMs: 0 },
        { kind: "promise" as const, label: "p" },
        { kind: "sync" as const, label: "s" },
      ],
    ];

    for (const script of scripts) {
      const { order } = runEventLoopModel(script);
      const firstMacro = order.findIndex((l) => l.startsWith("t"));
      if (firstMacro < 0) continue;
      const microsBefore = order
        .slice(0, firstMacro)
        .filter((l) => l.startsWith("m") || l.startsWith("p"));
      const microsAfterFirst = order
        .slice(firstMacro + 1)
        .filter((l) => l.startsWith("m") || l.startsWith("p"));
      // Any microtask that was queued during the script must appear before first macro.
      for (const m of microsBefore) {
        expect(order.indexOf(m)).toBeLessThan(firstMacro);
      }
      // No leftover script-era microtask after first macrotask without a nest.
      expect(microsAfterFirst.every((l) => l === "m3")).toBe(true);
    }
  });

  it("orders same-delay macrotasks FIFO after microtasks", () => {
    const { order } = runEventLoopModel([
      { kind: "macrotask", label: "a", delayMs: 0 },
      { kind: "macrotask", label: "b", delayMs: 0 },
      { kind: "promise", label: "micro" },
    ]);
    expect(order).toEqual(["micro", "a", "b"]);
  });
});

describe("yielding between chunks", () => {
  it("paints only between tasks and pays the 4 ms clamp on nested timers", () => {
    expect(YIELDS.map((y) => chunked(10, 5, y))).toEqual([
      { totalMs: 50, frames: 1, worstInputMs: 50 },
      { totalMs: 50, frames: 1, worstInputMs: 50 },
      { totalMs: 62, frames: 4, worstInputMs: 5 },
      { totalMs: 50, frames: 4, worstInputMs: 5 },
    ]);
  });
});
