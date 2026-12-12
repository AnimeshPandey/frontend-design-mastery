/**
 * Challenges for chapter 07.
 */
import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";
import { createFakeNetwork } from "../../../lib/fake-network.js";
import { networkFetch, setNow } from "./request-waterfalls.js";

describe("Challenge 1 — concurrency pool", () => {
  it("never runs more than limit fetches at once", async () => {
    const clock = fakeClock();
    setNow(() => clock.now());
    const net = createFakeNetwork({ clock, latencyMs: 100 });
    const urls = ["/1", "/2", "/3", "/4", "/5"];
    let maxInFlight = 0;
    const fetchImpl = async (url: string) => {
      const r = networkFetch(net)(url);
      maxInFlight = Math.max(maxInFlight, net.inFlight());
      return r;
    };
    // @ts-expect-error challenge export
    const { fetchPool } = await import("./request-waterfalls.js");
    await settle(clock, fetchPool(urls, fetchImpl, 2), 400);
    expect(maxInFlight).toBeLessThanOrEqual(2);
  });
});

describe("Challenge 2 — partial failure isolation", () => {
  it("returns ok results even when one URL fails", async () => {
    const clock = fakeClock();
    setNow(() => clock.now());
    const net = createFakeNetwork({ clock, latencyMs: 50 });
    // @ts-expect-error challenge export
    const { fetchSettled } = await import("./request-waterfalls.js");
    const fetchImpl = async (url: string) => {
      if (url === "/bad") throw new Error("boom");
      return networkFetch(net)(url);
    };
    const { results } = await settle(
      clock,
      fetchSettled(["/a", "/bad", "/c"], fetchImpl),
      50,
    );
    expect(results[0]?.status).toBe("fulfilled");
    expect(results[1]?.status).toBe("rejected");
    expect(results[2]?.status).toBe("fulfilled");
  });
});
