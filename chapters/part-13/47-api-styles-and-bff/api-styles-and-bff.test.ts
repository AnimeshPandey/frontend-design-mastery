import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  bffPlan,
  createLoader,
  depthOf,
  graphqlPlan,
  ORDER_PAGE,
  ORDER_VIEW,
  resolveOrders,
  restPlan,
  RTT_MS,
} from "./api-styles-and-bff.js";

describe("API style plans", () => {
  it("products sit three hops from the order", () => {
    expect(depthOf(ORDER_PAGE, "product")).toBe(3);
    expect(depthOf(ORDER_PAGE, "order")).toBe(1);
  });

  it("REST pays one round trip per dependency level", () => {
    const rest = restPlan(ORDER_PAGE);
    expect(rest).toMatchObject({ requests: 7, roundTrips: 3, latencyMs: 3 * RTT_MS });
  });

  it("GraphQL and BFF take one round trip, BFF with the smallest payload", () => {
    const rest = restPlan(ORDER_PAGE);
    const gql = graphqlPlan(ORDER_PAGE);
    const bff = bffPlan(ORDER_PAGE, ORDER_VIEW);
    expect([gql.requests, bff.requests]).toEqual([1, 1]);
    expect(bff.bytes).toBeLessThan(gql.bytes);
    expect(gql.bytes).toBeLessThan(rest.bytes);
  });
});

describe("batched loader", () => {
  it("returns each caller its own value in one batch", async () => {
    const batches: number[][] = [];
    const load = createLoader(async (keys: number[]) => {
      batches.push(keys);
      return keys.map((k) => k * 10);
    });
    expect(await Promise.all([load(1), load(2), load(3)])).toEqual([10, 20, 30]);
    expect(batches).toEqual([[1, 2, 3]]);
    await load(4);
    expect(batches).toHaveLength(2);
  });

  it("rejects every caller in a failed batch", async () => {
    const load = createLoader<number, number>(async () => {
      throw new Error("down");
    });
    const results = await Promise.allSettled([load(1), load(2)]);
    expect(results.map((r) => r.status)).toEqual(["rejected", "rejected"]);
  });

  it("property: N+1 costs n + 1 calls and batching costs 2 for any list size", async () => {
    const rng = mulberry32(5);
    for (let i = 0; i < 30; i++) {
      const n = rng.int(1, 200);
      expect(await resolveOrders(n, false)).toBe(n + 1);
      expect(await resolveOrders(n, true)).toBe(2);
    }
  });
});
