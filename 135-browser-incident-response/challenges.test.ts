import { describe, expect, it } from "vitest";

describe("Challenge 1: parse a Clear-Site-Data header", () => {
  it("keeps quoted known types in a fixed order and adds client hints with cache or cookies", async () => {
    // @ts-expect-error challenge
    const { parseClearSiteData } = await import("./browser-incident-response.js");
    expect(parseClearSiteData(`"storage", "cache"`)).toEqual(["cache", "clientHints", "storage"]);
    expect(parseClearSiteData(`"executionContexts"`)).toEqual(["executionContexts"]);
    expect(parseClearSiteData(` "cookies" ,"cookies",  "storage"`)).toEqual(["clientHints", "cookies", "storage"]);
    expect(parseClearSiteData(`"prerenderCache","prefetchCache"`)).toEqual(["prefetchCache", "prerenderCache"]);
  });

  it("ignores unquoted, unknown and differently cased types, and expands the wildcard", async () => {
    // @ts-expect-error challenge
    const { parseClearSiteData } = await import("./browser-incident-response.js");
    expect(parseClearSiteData(`cache, "Cookies", "everything", ""`)).toEqual([]);
    expect(parseClearSiteData(`"*"`)).toEqual(["cache", "clientHints", "cookies", "executionContexts", "prefetchCache", "prerenderCache", "storage"]);
    expect(parseClearSiteData(`"cache", *`)).toEqual(["cache", "clientHints"]);
    expect(parseClearSiteData("")).toEqual([]);
  });
});

describe("Challenge 2: decide what an open tab does after a version check", () => {
  const tab = (o: Partial<{ dirty: boolean; hidden: boolean; idleMs: number }> = {}) => ({ dirty: false, hidden: false, idleMs: 0, ...o });
  const policy = { revoked: [41, 42], minimum: 40 };

  it("reloads revoked builds at once and old builds when the person is away", async () => {
    // @ts-expect-error challenge
    const { reloadDecision } = await import("./browser-incident-response.js");
    expect(reloadDecision(42, policy, tab())).toBe("reload");
    expect(reloadDecision(42, policy, tab({ dirty: true }))).toBe("save-then-reload");
    expect(reloadDecision(39, policy, tab())).toBe("reload-when-idle");
    expect(reloadDecision(39, policy, tab({ hidden: true }))).toBe("reload");
    expect(reloadDecision(39, policy, tab({ idleMs: 300_000, dirty: true }))).toBe("save-then-reload");
    expect(reloadDecision(39, policy, tab({ idleMs: 299_999, dirty: true }))).toBe("reload-when-idle");
    expect(reloadDecision(40, policy, tab({ hidden: true }))).toBe("none");
    expect(reloadDecision(43, policy, tab())).toBe("none");
  });
});
