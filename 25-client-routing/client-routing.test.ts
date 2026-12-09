import { describe, expect, it } from "vitest";
import { createRouter } from "./client-routing.js";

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
