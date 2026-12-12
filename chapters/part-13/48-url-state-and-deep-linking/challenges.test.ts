import { describe, expect, it } from "vitest";

describe("Challenge 1 — canonical URL serialization", () => {
  it("sorts, dedups and drops defaults so equal filters give one string", async () => {
    // @ts-expect-error challenge
    const { canonicalize } = await import("./url-state-and-deep-linking.js");
    const defaults = { page: "1", sort: "relevance" };
    const a = canonicalize("sort=price&brand=b&page=1&brand=a&q=&brand=b", defaults);
    const b = canonicalize("brand=a&sort=price&brand=b&sort=price", defaults);
    expect(a).toBe("brand=a&brand=b&sort=price");
    expect(b).toBe(a);
    expect(canonicalize("page=1&sort=relevance", defaults)).toBe("");
    expect(canonicalize("q=caf%C3%A9+au+lait", defaults)).toBe("q=caf%C3%A9+au+lait");
  });
});

describe("Challenge 2 — Back/Forward restores transient state", () => {
  it("keeps scroll and panel state per history entry, outside the URL", async () => {
    // @ts-expect-error challenge
    const { createRestoringRouter } = await import("./url-state-and-deep-linking.js");
    const r = createRestoringRouter("/");
    r.navigate("/a");
    r.setTransient({ scrollY: 400, panel: "filters" });
    r.navigate("/b");
    r.setTransient({ scrollY: 50 });
    expect(r.back()).toEqual({ url: "/a", transient: { scrollY: 400, panel: "filters" } });
    expect(r.forward()).toEqual({ url: "/b", transient: { scrollY: 50 } });
    r.back();
    r.navigate("/c");
    expect(r.forward()).toEqual({ url: "/c", transient: {} });
    expect(r.back()).toEqual({ url: "/a", transient: { scrollY: 400, panel: "filters" } });
  });
});
