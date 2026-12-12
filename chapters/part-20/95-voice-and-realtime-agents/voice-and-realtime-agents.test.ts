import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { HISTORIES, PLAYERS, POLICIES, bargeIn, play, stream, target, turns, unheardMs } from "./voice-and-realtime-agents.js";

const sentence = (arrivals: number[]) => arrivals.map((arrived, seq) => ({ seq, sentence: 0, sent: seq * 20, arrived }));

describe("voice and realtime agents", () => {
  it("conceals a late packet with a fixed buffer and grows the adaptive one instead", () => {
    const ps = sentence([40, 60, 200, 100, 120]);
    expect(play(ps, PLAYERS[1])).toEqual({ glitches: 1, delay: 100 });
    expect(play(ps, PLAYERS[3]).glitches).toBe(1);
    expect(play(ps, PLAYERS[3]).delay).toBeGreaterThan(100);
    expect(target(sentence(Array.from({ length: 100 }, (_, i) => 40 + i * 20 + (i % 10 === 0 ? 70 : 0))))).toBe(80);
  });

  it("separates echo, short sounds and real interruptions", () => {
    const turn = { ms: 10_000, sounds: [{ kind: "echo" as const, at: 1_000, ms: 900 }, { kind: "backchannel" as const, at: 2_000, ms: 300 }, { kind: "interruption" as const, at: 5_000, ms: 2_000 }] };
    expect(bargeIn(turn, POLICIES[0])).toEqual({ ducks: [] });
    expect(bargeIn(turn, POLICIES[1]).stop).toEqual({ at: 1_030, by: "echo" });
    expect(bargeIn(turn, POLICIES[2]).stop).toEqual({ at: 2_200, by: "backchannel" });
    expect(bargeIn(turn, POLICIES[3])).toEqual({ ducks: [{ at: 2_150, by: "backchannel" }, { at: 5_150, by: "interruption" }], stop: { at: 5_500, by: "interruption" } });
    expect(HISTORIES.map((h) => unheardMs(turn, 5_500, h))).toEqual([4_500, 4_500, 0]);
  });

  it("property: a 200 ms buffer never plays early, ducking stops only for long speech, and history never overclaims after truncating to playback", () => {
    for (let seed = 0; seed < 30; seed++) {
      const rng = mulberry32(seed);
      const ps = stream(rng, 20);
      expect(play(ps, PLAYERS[2]).delay).toBeGreaterThanOrEqual(240);
      for (const t of turns(rng, 50)) {
        const o = bargeIn(t, POLICIES[3]);
        if (o.stop) {
          const s = t.sounds.find((x) => x.at + 500 === o.stop!.at && x.kind === o.stop!.by)!;
          expect(s.kind).not.toBe("echo");
          expect(s.ms).toBeGreaterThanOrEqual(500);
          const [kept, received, played] = HISTORIES.map((h) => unheardMs(t, o.stop!.at, h));
          expect(played).toBe(0);
          expect(received!).toBeLessThanOrEqual(kept!);
        }
      }
    }
  });
});
