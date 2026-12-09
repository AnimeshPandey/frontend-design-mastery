import { describe, expect, it } from "vitest";
import { createServiceWorkerModel } from "./service-worker-cache.js";

describe("ServiceWorkerModel", () => {
  it("cache-first hits precache", () => {
    const sw = createServiceWorkerModel();
    sw.install("v1", ["/a"]);
    sw.activate({ skipWaiting: true });
    expect(sw.navigate("/a").from).toBe("cache");
    expect(sw.navigate("/b").from).toBe("network");
    expect(sw.hitRatio()).toBeCloseTo(0.5);
  });

  it("skipWaiting promotes waiting worker", () => {
    const sw = createServiceWorkerModel({ initialClients: 2 });
    sw.install("v1", ["/"]);
    sw.activate({ skipWaiting: true });
    sw.install("v2", ["/"]);
    expect(sw.waitingVersion()).toBe("v2");
    sw.activate({ skipWaiting: true });
    expect(sw.activeVersion()).toBe("v2");
    expect(sw.waitingVersion()).toBeNull();
  });
});
