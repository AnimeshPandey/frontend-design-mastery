import { describe, expect, it } from "vitest";

describe("Challenge 1 — heartbeat timeout", () => {
  it("drops connection when ping is missed", async () => {
    // @ts-expect-error challenge
    const { createWsClientWithHeartbeat } = await import("./realtime-transport.js");
    const { fakeClock } = await import("../../../lib/clock.js");
    const clock = fakeClock(0);
    const ws = createWsClientWithHeartbeat({ clock, pingMs: 100, timeoutMs: 250 });
    ws.connect();
    clock.advance(300);
    expect(ws.isConnected()).toBe(false);
  });
});

describe("Challenge 2 — auth refresh mid-connection", () => {
  it("refreshes token without tearing down forever", async () => {
    // @ts-expect-error challenge
    const { createAuthedWs } = await import("./realtime-transport.js");
    const ws = createAuthedWs({ token: "old" });
    ws.connect();
    ws.refreshToken("new");
    expect(ws.token()).toBe("new");
    expect(ws.isConnected()).toBe(true);
  });
});
