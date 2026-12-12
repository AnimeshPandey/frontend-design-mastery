import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { FAILOVERS, HEARTBEAT_MS, MISSED, RECONNECT_MS, STRATEGIES, connections, gap, losses, signOuts, sounds } from "./cross-tab-coordination.js";

describe("cross-tab coordination", () => {
  it("counts streams against the six HTTP/1.1 connections per origin", () => {
    expect(connections(8, STRATEGIES[0])).toEqual({ streams: 8, stalled: 2, forFetches: 0 });
    expect(connections(8, STRATEGIES[1])).toEqual({ streams: 8, stalled: 2, forFetches: 0 });
    expect(connections(8, STRATEGIES[2])).toEqual({ streams: 1, stalled: 0, forFetches: 5 });
    expect(connections(3, STRATEGIES[3])).toEqual({ streams: 1, stalled: 0, forFetches: 5 });
  });

  it("plays one sound per message only when one place receives it", () => {
    expect(sounds(mulberry32(1), 8, 50, STRATEGIES[0])).toBe(400);
    expect(sounds(mulberry32(1), 8, 50, STRATEGIES[2])).toBe(50);
    expect(sounds(mulberry32(1), 8, 50, STRATEGIES[3])).toBe(50);
  });

  it("signs out only when two tabs refresh with the same rotating token", () => {
    expect(signOuts(mulberry32(2), 1, 30, STRATEGIES[0])).toBe(0);
    expect(signOuts(mulberry32(2), 8, 30, STRATEGIES[2])).toBe(0);
    expect(signOuts(mulberry32(2), 8, 2, STRATEGIES[0])).toBeGreaterThan(signOuts(mulberry32(2), 8, 2, STRATEGIES[1]));
  });

  it("fails over on close at once, on freeze only by stealing or with a SharedWorker", () => {
    const close = { kind: "close" as const, frozenMs: 0 };
    const freeze = { kind: "freeze" as const, frozenMs: 600_000 };
    expect(FAILOVERS.map((f) => gap(close, f))).toEqual([RECONNECT_MS, RECONNECT_MS, 0]);
    expect(FAILOVERS.map((f) => gap(freeze, f))).toEqual([600_000, HEARTBEAT_MS * MISSED + RECONNECT_MS, 0]);
  });

  it("property: BroadcastChannel plays between one and every tab's sound, and stealing never waits longer than the lock", () => {
    for (let seed = 0; seed < 20; seed++) {
      const tabs = 2 + (seed % 10);
      const played = sounds(mulberry32(seed), tabs, 40, STRATEGIES[1]);
      expect(played).toBeGreaterThanOrEqual(40);
      expect(played).toBeLessThanOrEqual(40 * tabs);
      for (const l of losses(mulberry32(seed), 30)) expect(gap(l, FAILOVERS[1])).toBeLessThanOrEqual(gap(l, FAILOVERS[0]));
    }
  });
});
