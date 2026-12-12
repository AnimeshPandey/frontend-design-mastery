import { describe, expect, it } from "vitest";

describe("Challenge 1 — intent-based prefetch", () => {
  it("prefetches after a hover dwell or on press, once per link, within a budget, and respects Save-Data", async () => {
    // @ts-expect-error challenge
    const { createIntentPrefetcher } = await import("./prefetch-prerender-and-bfcache.js");
    const p = createIntentPrefetcher({ dwellMs: 65, budget: 3, saveData: false });
    p.pointerenter("/a", 0);
    expect(p.tick(50)).toEqual([]);
    expect(p.tick(70)).toEqual(["/a"]);
    expect(p.tick(200)).toEqual([]);
    p.pointerenter("/b", 300);
    p.pointerleave("/b", 340);
    expect(p.tick(400)).toEqual([]);
    p.pointerdown("/c", 410);
    expect(p.tick(410)).toEqual(["/c"]);
    p.pointerleave("/a", 420);
    p.pointerenter("/a", 500);
    expect(p.tick(600)).toEqual([]);
    p.pointerenter("/d", 700);
    expect(p.tick(800)).toEqual(["/d"]);
    p.pointerenter("/e", 900);
    p.pointerdown("/f", 905);
    expect(p.tick(1_000)).toEqual([]);
    expect(p.prefetched()).toEqual(["/a", "/c", "/d"]);
    const lite = createIntentPrefetcher({ dwellMs: 65, budget: 3, saveData: true });
    lite.pointerenter("/x", 0);
    expect(lite.tick(500)).toEqual([]);
    lite.pointerdown("/y", 600);
    expect(lite.tick(600)).toEqual(["/y"]);
  });
});

describe("Challenge 2 — back/forward cache eligibility", () => {
  it("lists every reason a page would not be restored", async () => {
    // @ts-expect-error challenge
    const { bfcacheBlockers } = await import("./prefetch-prerender-and-bfcache.js");
    expect(bfcacheBlockers({ listeners: ["pagehide", "pageshow", "beforeunload"], headers: { "cache-control": "max-age=0, private" }, open: [] })).toEqual([]);
    expect(
      bfcacheBlockers({
        listeners: ["click", "unload"],
        headers: { "Cache-Control": "private, No-Store" },
        open: ["websocket", "indexeddb-transaction", "broadcastchannel"],
      }),
    ).toEqual(["unload listener", "Cache-Control: no-store", "open WebSocket", "IndexedDB transaction in progress"]);
    expect(bfcacheBlockers({ listeners: [], headers: { "Cache-Control": "no-store-ish" }, open: ["webrtc"] })).toEqual(["open WebRTC connection"]);
  });
});
