import { describe, expect, it } from "vitest";
import { SKEW_POLICIES, createRouter, skewRun } from "./client-routing.js";
import { mulberry32 } from "../../../lib/rng.js";

const routes = [
  { path: "/", name: "home" },
  { path: "/users/:id", name: "user" },
];

describe("RouterModel", () => {
  it("parses params and restores scroll on back", () => {
    const r = createRouter(routes, "/");
    r.setScrollY(120);
    const nav = r.navigate("/users/9", { scrollY: 0 });
    expect(nav.ok && nav.match.params.id).toBe("9");
    r.setScrollY(50);
    const back = r.back();
    expect(back.ok).toBe(true);
    expect(r.getScrollY()).toBe(120);
  });

  it("blocks navigation when dirty", () => {
    const r = createRouter(routes, "/");
    r.setDirty(true);
    const nav = r.navigate("/users/1");
    expect(nav.ok).toBe(false);
    expect(nav.blocked).toBe(true);
  });

  it("returns not-found for unmatched paths", () => {
    const r = createRouter(routes, "/");
    const nav = r.navigate("/nope");
    expect(nav.ok).toBe(false);
    expect(nav.blocked).toBe(false);
  });

  it("keeps history length/index invariants", () => {
    const r = createRouter(routes, "/");
    r.navigate("/users/1");
    r.navigate("/users/2");
    expect(r.historyLength()).toBe(3);
    expect(r.index()).toBe(2);
    r.back();
    expect(r.index()).toBe(1);
    expect(r.index()).toBeLessThan(r.historyLength());
  });
});

describe("property: history stays consistent", () => {
  const propRoutes = [
    { path: "/", name: "home" },
    { path: "/users/:id", name: "user" },
    { path: "/settings", name: "settings" },
  ];
  it("over random navigations the index stays in range, location matches the entry, and params round-trip", () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const r = createRouter(propRoutes, "/");
      for (let k = rng.int(1, 30); k > 0; k--) {
        const op = rng.int(0, 3);
        if (op === 0) {
          const id = String.fromCharCode(...Array.from({ length: rng.int(1, 6) }, () => rng.int(32, 126)));
          const res = r.navigate(`/users/${encodeURIComponent(id)}`);
          expect(res.ok && res.match.params.id).toBe(id);
        } else if (op === 1) r.navigate("/settings", { replace: rng.next() < 0.3 });
        else if (op === 2) r.back();
        else r.forward();
        expect(r.index()).toBeGreaterThanOrEqual(0);
        expect(r.index()).toBeLessThan(r.historyLength());
        expect(r.location()).toBe(r.entries()[r.index()]!.pathname);
      }
      const here = r.location();
      if (r.back().ok) {
        r.forward();
        expect(r.location()).toBe(here);
      }
    }
  });
});

describe("skewRun", () => {
  it("trades failed navigations, reloads and stale code after a release", () => {
    const tab = [{ openH: 9, navsH: [9.5, 11, 12], routes: [0, 0, 1] }];
    expect(SKEW_POLICIES.map((p) => skewRun(tab, p))).toEqual([
      { navs: 3, failed: 1, reloads: 1, stale: 1, longestH: 1 },
      { navs: 3, failed: 0, reloads: 1, stale: 1, longestH: 1 },
      { navs: 3, failed: 0, reloads: 0, stale: 2, longestH: 2 },
      { navs: 3, failed: 0, reloads: 1, stale: 0, longestH: 0 },
    ]);
  });
});
