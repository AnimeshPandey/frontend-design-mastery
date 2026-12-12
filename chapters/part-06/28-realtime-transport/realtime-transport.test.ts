import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";
import { mulberry32 } from "../../../lib/rng.js";
import { TRANSPORTS, createSseClient, createWsClient, deliver } from "./realtime-transport.js";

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

describe("property: drops never duplicate or lose events when the client replays on reconnect", () => {
  it("keeps at most one socket, applies each id once, and ends with every distinct id applied", () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const clock = fakeClock(0);
      const c = createSseClient({ clock, rng: mulberry32(seed + 1), reconnect: { baseMs: 10, maxMs: 200 } });
      c.connect();
      const ids = new Set<string>();
      let was = true;
      const tick = (ms: number) => {
        clock.advance(ms);
        if (c.isConnected() && !was) c.replayFrom(c.lastEventId());
        was = c.isConnected();
      };
      for (let k = rng.int(1, 40); k > 0; k--) {
        const op = rng.int(0, 3);
        if (op === 0) {
          c.drop();
          was = false;
        } else if (op === 1) tick(rng.int(0, 300));
        else {
          const id = `e${rng.int(0, 15)}`;
          if (!ids.has(id)) {
            ids.add(id);
            c.push({ id, data: id });
          }
        }
        expect(c.activeSockets()).toBeLessThanOrEqual(1);
      }
      tick(1_000);
      if (!was) tick(1_000);
      c.replayFrom(c.lastEventId());
      const applied = c.applied().map((e) => e.id);
      expect(new Set(applied).size).toBe(applied.length);
      expect(new Set(applied)).toEqual(ids);
    }
  });
});

describe("deliver", () => {
  it("counts requests, bytes and delay per transport", () => {
    const feed = { events: [1000, 1020, 70_000], phase: 0 };
    expect(TRANSPORTS.map((t) => deliver(feed, t, 100_000))).toEqual([
      { requests: 20, bytes: 14_600, delays: [4100, 4080, 100] },
      { requests: 4, bytes: 3400, delays: [29_100, 29_080, 20_100] },
      { requests: 6, bytes: 4800, delays: [50, 130, 50] },
      { requests: 1, bytes: 1480, delays: [50, 50, 50] },
      { requests: 1, bytes: 1342, delays: [50, 50, 50] },
    ]);
  });
});
