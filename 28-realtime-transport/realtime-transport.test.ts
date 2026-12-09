import { describe, expect, it } from "vitest";
import { fakeClock } from "../lib/clock.js";
import { mulberry32 } from "../lib/rng.js";
import { createSseClient, createWsClient } from "./realtime-transport.js";

describe("realtime transport", () => {
  it("keeps at most one active socket across reconnects", () => {
    const clock = fakeClock(0);
    const ws = createWsClient({
      clock,
      rng: mulberry32(1),
      reconnect: { baseMs: 10, maxMs: 100, jitter: false },
    });
    ws.connect();
    ws.drop();
    clock.advance(100);
    expect(ws.activeSockets()).toBeLessThanOrEqual(1);
    expect(ws.isConnected()).toBe(true);
  });

  it("replays from Last-Event-ID", () => {
    const sse = createSseClient({ clock: fakeClock(0) });
    sse.connect();
    sse.push({ id: "1", data: "a" });
    sse.push({ id: "2", data: "b" });
    sse.push({ id: "3", data: "c" });
    // simulate gap fill
    const gap = sse.replayFrom("1");
    expect(gap.map((e) => e.id)).toEqual(["2", "3"]);
  });

  it("does not double-apply the same event id", () => {
    const sse = createSseClient({ clock: fakeClock(0) });
    sse.connect();
    sse.push({ id: "1", data: "a" });
    sse.push({ id: "1", data: "a" });
    expect(sse.applied()).toHaveLength(1);
  });
});
