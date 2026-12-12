import { describe, expect, it } from "vitest";
import { advanceAsync, fakeClock } from "../../../lib/clock.js";

describe("Challenge 1 — half-open circuit breaker", () => {
  it("opens after failures, lets one probe through after the cooldown, and closes on success", async () => {
    // @ts-expect-error challenge
    const { createCircuitBreaker } = await import("./client-resilience-patterns.js");
    const clock = fakeClock();
    const cb = createCircuitBreaker({ clock, failureThreshold: 3, openMs: 1_000 });
    const fail = () => Promise.reject(new Error("down"));
    for (let i = 0; i < 3; i++) await expect(cb.call(fail)).rejects.toThrow("down");
    expect(cb.state()).toBe("open");
    await expect(cb.call(() => Promise.resolve(1))).rejects.toThrow("circuit open");
    clock.advance(1_000);
    expect(cb.state()).toBe("half-open");
    let release!: (v: number) => void;
    const probe = cb.call(() => new Promise<number>((r) => (release = r)));
    await expect(cb.call(() => Promise.resolve(2))).rejects.toThrow("circuit open");
    release(7);
    expect(await probe).toBe(7);
    expect(cb.state()).toBe("closed");
    for (let i = 0; i < 3; i++) await expect(cb.call(fail)).rejects.toThrow();
    clock.advance(1_000);
    await expect(cb.call(fail)).rejects.toThrow("down");
    expect(cb.state()).toBe("open");
  });
});

describe("Challenge 2 — hedged requests", () => {
  it("starts a second attempt after a delay, keeps the first answer and aborts the loser", async () => {
    // @ts-expect-error challenge
    const { hedge } = await import("./client-resilience-patterns.js");
    const clock = fakeClock();
    const signals: AbortSignal[] = [];
    const delays = [500, 100];
    const attempt = (signal: AbortSignal) => {
      const i = signals.push(signal) - 1;
      return new Promise<string>((resolve) => clock.setTimeout(() => resolve(`attempt ${i}`), delays[i]!));
    };
    const slow = hedge({ clock, hedgeAfterMs: 200, attempt });
    await advanceAsync(clock, 300);
    expect(await slow).toBe("attempt 1");
    expect(signals.map((s) => s.aborted)).toEqual([true, false]);

    signals.length = 0;
    delays[0] = 150;
    const fast = hedge({ clock, hedgeAfterMs: 200, attempt });
    await advanceAsync(clock, 1_000);
    expect(await fast).toBe("attempt 0");
    expect(signals).toHaveLength(1);
  });
});
