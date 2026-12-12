import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";

describe("Challenge 1 — request batching window", () => {
  it("collects keys for windowMs, dedups them, and sends one batch per window", async () => {
    // @ts-expect-error challenge
    const { createBatcher } = await import("./api-styles-and-bff.js");
    const clock = fakeClock();
    const sent: string[][] = [];
    const b = createBatcher({
      clock,
      windowMs: 10,
      send: (keys: string[]) => {
        sent.push(keys);
        return Object.fromEntries(keys.map((k) => [k, k.toUpperCase()]));
      },
    });
    const first = Promise.all([b.load("a"), b.load("b"), b.load("a")]);
    clock.advance(5);
    const third = b.load("c");
    clock.advance(5);
    expect(await first).toEqual(["A", "B", "A"]);
    expect(await third).toBe("C");
    expect(sent).toEqual([["a", "b", "c"]]);
    const later = b.load("d");
    clock.advance(10);
    expect(await later).toBe("D");
    expect(sent).toEqual([["a", "b", "c"], ["d"]]);
  });
});

describe("Challenge 2 — per-field partial failure", () => {
  it("nulls a failed optional field and records its path", async () => {
    // @ts-expect-error challenge
    const { resolvePartial } = await import("./api-styles-and-bff.js");
    const res = resolvePartial(
      {
        order: () => ({ id: 1 }),
        customer: () => {
          throw new Error("customer service down");
        },
        shipment: () => ({ eta: "Tue" }),
      },
      { required: ["order"] },
    );
    expect(res).toEqual({
      data: { order: { id: 1 }, customer: null, shipment: { eta: "Tue" } },
      errors: [{ path: ["customer"], message: "customer service down" }],
    });
  });

  it("a failed required field nulls the whole response", async () => {
    // @ts-expect-error challenge
    const { resolvePartial } = await import("./api-styles-and-bff.js");
    const res = resolvePartial(
      {
        order: () => {
          throw new Error("db");
        },
        shipment: () => ({ eta: "Tue" }),
      },
      { required: ["order"] },
    );
    expect(res).toEqual({ data: null, errors: [{ path: ["order"], message: "db" }] });
  });
});
