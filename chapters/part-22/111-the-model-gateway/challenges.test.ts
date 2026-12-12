import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

describe("Challenge 1 — a token bucket that settles on actual usage", () => {
  it("starts full, refills at its rate up to its size, and says how long to wait", async () => {
    // @ts-expect-error challenge
    const { tokenBucket } = await import("./the-model-gateway.js");
    const b = tokenBucket({ rate: 10, size: 100 });
    expect(b.take(0, 60)).toEqual({ ok: true, remaining: 40 });
    expect(b.take(0, 50)).toEqual({ ok: false, retryAfter: 1 });
    expect(b.take(1, 50)).toEqual({ ok: true, remaining: 0 });
    expect(b.take(0.5, 1)).toEqual({ ok: false, retryAfter: 0.1 });
    expect(b.take(100, 1)).toEqual({ ok: true, remaining: 99 });
    expect(() => b.take(100, 101)).toThrow(RangeError);
    expect(() => tokenBucket({ rate: 0, size: 10 })).toThrow(RangeError);
  });

  it("returns unused estimate and charges overruns when a request settles", async () => {
    // @ts-expect-error challenge
    const { tokenBucket } = await import("./the-model-gateway.js");
    const b = tokenBucket({ rate: 10, size: 100 });
    expect(b.take(0, 80)).toEqual({ ok: true, remaining: 20 });
    expect(b.settle(0, 80, 30)).toBe(70);
    expect(b.settle(0, 10, 150)).toBe(-70);
    expect(b.take(2, 10)).toEqual({ ok: false, retryAfter: 6 });
    expect(b.settle(20, 50, 0)).toBe(100);
  });

  it("property: never admits more than its size plus what it refilled", async () => {
    // @ts-expect-error challenge
    const { tokenBucket } = await import("./the-model-gateway.js");
    const rng = mulberry32(111);
    for (let trial = 0; trial < 50; trial++) {
      const [rate, size] = [rng.int(1, 50), rng.int(50, 500)];
      const b = tokenBucket({ rate, size });
      let t = 0;
      let admitted = 0;
      for (let i = 0; i < 200; i++) {
        t += rng.next() * 2;
        const cost = rng.int(1, size);
        if (b.take(t, cost).ok) admitted += cost;
      }
      expect(admitted).toBeLessThanOrEqual(size + rate * t + 1e-9);
    }
  });
});

const models = [
  { id: "fast-small", provider: "p1", context: 32_000, inputPrice: 1, outputPrice: 4, latency: 0.4, features: ["tools"] },
  { id: "big", provider: "p1", context: 200_000, inputPrice: 3, outputPrice: 15, latency: 0.9, features: ["tools", "vision"] },
  { id: "big-alt", provider: "p2", context: 200_000, inputPrice: 3, outputPrice: 15, latency: 1.2, features: ["tools", "vision"] },
  { id: "cheap", provider: "p3", context: 128_000, inputPrice: 0.5, outputPrice: 2, latency: 2, features: [] },
];
const req = { inputTokens: 10_000, maxOutput: 1_000, prefer: "price" };

describe("Challenge 2 — route a request to the models that can serve it", () => {
  it("orders the models that fit by price or latency, breaking ties by the other", async () => {
    // @ts-expect-error challenge
    const { route } = await import("./the-model-gateway.js");
    expect(route(models, req, {}, 0)).toEqual(["cheap", "fast-small", "big", "big-alt"]);
    expect(route(models, { ...req, prefer: "latency" }, {}, 0)).toEqual(["fast-small", "big", "big-alt", "cheap"]);
    expect(route([models[2], models[1]], req, {}, 0)).toEqual(["big", "big-alt"]);
  });

  it("drops models that are too small, lack a feature or are not allowed", async () => {
    // @ts-expect-error challenge
    const { route } = await import("./the-model-gateway.js");
    expect(route(models, { ...req, features: ["vision"] }, {}, 0)).toEqual(["big", "big-alt"]);
    expect(route(models, { ...req, inputTokens: 100_000 }, {}, 0)).toEqual(["cheap", "big", "big-alt"]);
    expect(route(models, { ...req, inputTokens: 31_000 }, {}, 0)).toEqual(["cheap", "fast-small", "big", "big-alt"]);
    expect(route(models, { ...req, inputTokens: 31_001 }, {}, 0)).toEqual(["cheap", "big", "big-alt"]);
    expect(route(models, { ...req, allowed: ["big-alt", "fast-small"] }, {}, 0)).toEqual(["fast-small", "big-alt"]);
    expect(() => route(models, { ...req, inputTokens: 250_000 }, {}, 0)).toThrow(RangeError);
  });

  it("tries providers whose circuit is open last, until it closes", async () => {
    // @ts-expect-error challenge
    const { route } = await import("./the-model-gateway.js");
    const health = { p1: { openUntil: 30 } };
    expect(route(models, req, health, 10)).toEqual(["cheap", "big-alt", "fast-small", "big"]);
    expect(route(models, req, health, 30)).toEqual(["cheap", "fast-small", "big", "big-alt"]);
  });
});
