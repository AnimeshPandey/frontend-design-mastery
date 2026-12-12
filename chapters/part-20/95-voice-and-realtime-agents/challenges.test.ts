import { describe, expect, it } from "vitest";

describe("Challenge 1 — barge-in actions from mic and playback events", () => {
  it("ducks, unducks and stops with the position actually played", async () => {
    // @ts-expect-error challenge
    const { bargeInActions } = await import("./voice-and-realtime-agents.js");
    const events = [
      { t: 0, type: "agentAudioStart" },
      { t: 500, type: "played", ms: 400 },
      { t: 1000, type: "played", ms: 900 },
      { t: 1200, type: "speechStart" },
      { t: 1300, type: "speechEnd" },
      { t: 1500, type: "played", ms: 1400 },
      { t: 1600, type: "speechStart" },
      { t: 1800, type: "speechEnd" },
      { t: 2000, type: "played", ms: 1900 },
      { t: 2100, type: "speechStart" },
      { t: 2500, type: "played", ms: 2400 },
      { t: 3000, type: "speechEnd" },
      { t: 3100, type: "agentAudioEnd" },
      { t: 4000, type: "agentAudioStart" },
      { t: 4100, type: "speechStart" },
      { t: 4200, type: "speechEnd" },
      { t: 5000, type: "agentAudioEnd" },
      { t: 5100, type: "speechStart" },
      { t: 5800, type: "speechEnd" },
      { t: 6000, type: "speechStart" },
      { t: 6100, type: "agentAudioStart" },
      { t: 7000, type: "speechEnd" },
      { t: 7200, type: "agentAudioEnd" },
      { t: 8000, type: "agentAudioStart" },
      { t: 8100, type: "speechStart" },
      { t: 8400, type: "agentAudioEnd" },
      { t: 9000, type: "speechEnd" },
    ];
    expect(bargeInActions(events)).toEqual([
      { t: 1750, type: "duck" },
      { t: 1800, type: "unduck" },
      { t: 2250, type: "duck" },
      { t: 2600, type: "stop", audioEndMs: 2400 },
      { t: 6250, type: "duck" },
      { t: 6600, type: "stop", audioEndMs: 0 },
      { t: 8250, type: "duck" },
      { t: 8400, type: "unduck" },
    ]);
  });

  it("fires a threshold only if the speech is still going when it is reached", async () => {
    // @ts-expect-error challenge
    const { bargeInActions } = await import("./voice-and-realtime-agents.js");
    const events = [
      { t: 0, type: "agentAudioStart" },
      { t: 100, type: "speechStart" },
      { t: 250, type: "speechEnd" },
      { t: 300, type: "speechStart" },
      { t: 350, type: "played", ms: 300 },
      { t: 600, type: "played", ms: 550 },
      { t: 900, type: "speechEnd" },
    ];
    expect(bargeInActions(events)).toEqual([{ t: 450, type: "duck" }, { t: 800, type: "stop", audioEndMs: 550 }]);
    expect(bargeInActions(events, { duckAfter: Infinity, stopAfter: 300 })).toEqual([{ t: 600, type: "stop", audioEndMs: 550 }]);
    expect(bargeInActions([])).toEqual([]);
  });
});

describe("Challenge 2 — schedule playout and estimate jitter", () => {
  it("plays, drops and conceals packets, ignoring duplicates", async () => {
    // @ts-expect-error challenge
    const { playoutSchedule } = await import("./voice-and-realtime-agents.js");
    const packets = [
      { seq: 0, arrived: 100 },
      { seq: 1, arrived: 120 },
      { seq: 3, arrived: 170 },
      { seq: 2, arrived: 175 },
      { seq: 2, arrived: 180 },
      { seq: 5, arrived: 260 },
      { seq: 6, arrived: 300 },
    ];
    const r = playoutSchedule(packets, 40);
    expect(r).toMatchObject({ played: 4, late: [5, 6], lost: [4] });
    expect(r.jitter).toBeCloseTo(4.603118896484375, 9);
  });

  it("anchors the schedule on the first packet to arrive, whatever its number", async () => {
    // @ts-expect-error challenge
    const { playoutSchedule } = await import("./voice-and-realtime-agents.js");
    const r = playoutSchedule([{ seq: 2, arrived: 500 }, { seq: 0, arrived: 505 }, { seq: 1, arrived: 520 }], 20);
    expect(r).toMatchObject({ played: 1, late: [0, 1], lost: [] });
    expect(r.jitter).toBeCloseTo(2.94921875, 9);
    expect(playoutSchedule([], 60)).toEqual({ played: 0, late: [], lost: [], jitter: 0 });
  });
});
