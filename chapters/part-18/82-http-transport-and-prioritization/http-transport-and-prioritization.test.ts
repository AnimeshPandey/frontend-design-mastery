import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ORIGINS, load, loadOrigins, page, type Network, type Resource } from "./http-transport-and-prioritization.js";

describe("page", () => {
  it("has 31 resources and discovers fonts only after the CSS", () => {
    const p = page(false);
    expect(p).toHaveLength(31);
    expect(p.reduce((a, r) => a + r.kb, 0)).toBe(2_030);
    expect(p.filter((r) => r.after === "css").map((r) => r.name)).toEqual(["font regular", "font bold"]);
    expect(page(true).find((r) => r.name === "hero image")!.urgency).toBe(1);
  });
});

describe("transport", () => {
  it("property: no load beats setup plus transfer, HTTP/3 never loses to HTTP/2, fetchpriority never delays the hero", () => {
    for (let seed = 0; seed < 25; seed++) {
      const r = mulberry32(seed);
      const net: Network = { kbPerMs: 0.2 + r.next() * 1.8, rttMs: r.int(20, 200), loss: 0 };
      const floor = 2 * net.rttMs + 2_030 / net.kbPerMs;
      const h2 = load(mulberry32(1), page(true), { protocol: "HTTP/2", prioritize: true }, net);
      const h3 = load(mulberry32(1), page(true), { protocol: "HTTP/3", prioritize: true }, net);
      const h2default = load(mulberry32(1), page(false), { protocol: "HTTP/2", prioritize: true }, net);
      expect(h2.complete).toBeGreaterThanOrEqual(Math.floor(floor));
      expect(h3.complete).toBeLessThanOrEqual(h2.complete);
      expect(h2.lcp).toBeLessThanOrEqual(h2default.lcp);
      expect(h2.heldBack + h3.heldBack).toBe(0);
    }
  });

  it("only TCP holds one stream's data back for another stream's lost packet", () => {
    const lossy: Network = { kbPerMs: 0.625, rttMs: 80, loss: 0.02 };
    for (let seed = 0; seed < 5; seed++) {
      expect(load(mulberry32(seed), page(true), { protocol: "HTTP/3", prioritize: true }, lossy).heldBack).toBe(0);
      expect(load(mulberry32(seed), page(false), { protocol: "HTTP/2", prioritize: false }, lossy).heldBack).toBeGreaterThan(0);
    }
  });
});

describe("loadOrigins", () => {
  it("pays a setup per extra origin and splits the link between busy connections", () => {
    const r = (name: string, kb: number, urgency: number, incremental: boolean, after: string | null): Resource => ({ name, kb, urgency, incremental, after });
    const tiny = [r("html", 10, 0, false, null), r("css", 10, 0, false, "html"), r("hero image", 20, 1, true, "html"), r("font regular", 10, 1, false, "css"), r("font bold", 10, 1, false, "css")];
    expect(ORIGINS.map((o) => loadOrigins(tiny, o, { kbPerMs: 1, rttMs: 10, loss: 0 }))).toEqual([
      { connections: 1, firstRender: 90, lcp: 100, complete: 100 },
      { connections: 2, firstRender: 110, lcp: 110, complete: 110 },
      { connections: 2, firstRender: 110, lcp: 80, complete: 110 },
      { connections: 2, firstRender: 100, lcp: 90, complete: 100 },
      { connections: 3, firstRender: 110, lcp: 90, complete: 110 },
    ]);
  });

  it("matches load on one origin", () => {
    const net: Network = { kbPerMs: 0.625, rttMs: 80, loss: 0 };
    const { heldBack, ...one } = load(mulberry32(1), page(true), { protocol: "HTTP/2", prioritize: true }, net);
    expect(heldBack).toBe(0);
    expect(loadOrigins(page(true), ORIGINS[0], net)).toEqual({ connections: 1, ...one });
  });
});
