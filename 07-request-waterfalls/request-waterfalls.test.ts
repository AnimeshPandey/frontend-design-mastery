import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../lib/clock.js";
import { createFakeNetwork } from "../lib/fake-network.js";
import {
  fetchDag,
  fetchParallel,
  fetchSequential,
  networkFetch,
  setNow,
} from "./request-waterfalls.js";

describe("request waterfalls", () => {
  it("sequential issues one request after another (3 history entries)", async () => {
    const clock = fakeClock();
    setNow(() => clock.now());
    const net = createFakeNetwork({ clock, latencyMs: 50 });
    await settle(
      clock,
      fetchSequential(["/a", "/b", "/c"], networkFetch(net)),
      5000,
    );
    expect(net.history()).toHaveLength(3);
    expect(net.inFlight()).toBe(0);
  });

  it("parallel overlaps requests (peak in-flight reaches 3)", async () => {
    const clock = fakeClock();
    setNow(() => clock.now());
    const net = createFakeNetwork({ clock, latencyMs: 50 });
    let peak = 0;
    const fetchImpl = (url: string) => {
      const p = networkFetch(net)(url);
      peak = Math.max(peak, net.inFlight());
      return p;
    };
    await settle(clock, fetchParallel(["/a", "/b", "/c"], fetchImpl), 5000);
    expect(peak).toBe(3);
  });

  it("DAG runs dependents only after deps finish", async () => {
    const clock = fakeClock();
    setNow(() => clock.now());
    const net = createFakeNetwork({ clock, latencyMs: 100 });
    const order: string[] = [];
    const fetchImpl = async (url: string) => {
      order.push(url);
      return networkFetch(net)(url);
    };
    await settle(
      clock,
      fetchDag(
        {
          a: { url: "/a", deps: [] },
          b: { url: "/b", deps: ["a"] },
          c: { url: "/c", deps: ["a"] },
        },
        fetchImpl,
      ),
      5000,
    );
    expect(order[0]).toBe("/a");
    expect(order.slice(1).sort()).toEqual(["/b", "/c"]);
  });
});
