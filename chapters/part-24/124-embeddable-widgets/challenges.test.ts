import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const parent = { name: "host window" };
const policy = { origins: ["https://app.customer.example", "https://admin.customer.example"], source: parent, protocol: "acme-widget", versions: [2, 3], types: ["init", "resize", "theme"] };
const msg = (data: unknown, over: Record<string, unknown> = {}) => ({ origin: "https://app.customer.example", source: parent, data, ...over });

describe("Challenge 1: accept only messages the widget expects, from the page it expects", () => {
  it("accepts a well-formed message and returns its parts", async () => {
    // @ts-expect-error challenge
    const { checkMessage } = await import("./embeddable-widgets.js");
    expect(checkMessage(msg({ protocol: "acme-widget", version: "3.1", type: "theme", payload: { dark: true } }), policy)).toEqual({ ok: true, version: 3, type: "theme", payload: { dark: true } });
    expect(checkMessage(msg({ protocol: "acme-widget", version: "2.0", type: "init" }, { origin: "https://admin.customer.example" }), policy)).toEqual({ ok: true, version: 2, type: "init", payload: undefined });
  });

  it("rejects with the first reason that applies", async () => {
    // @ts-expect-error challenge
    const { checkMessage } = await import("./embeddable-widgets.js");
    const good = { protocol: "acme-widget", version: "3.0", type: "resize" };
    expect(checkMessage(msg(good, { origin: "https://evil.example" }), policy)).toEqual({ ok: false, reason: "wrong origin" });
    expect(checkMessage(msg(good, { origin: "null" }), { ...policy, origins: ["null"] })).toEqual({ ok: false, reason: "wrong origin" });
    expect(checkMessage(msg(good, { source: { name: "another frame" } }), policy)).toEqual({ ok: false, reason: "wrong source" });
    expect(checkMessage(msg("resize"), policy)).toEqual({ ok: false, reason: "not ours" });
    expect(checkMessage(msg({ ...good, protocol: "other" }), policy)).toEqual({ ok: false, reason: "not ours" });
    expect(checkMessage(msg({ ...good, version: "1.9" }), policy)).toEqual({ ok: false, reason: "unsupported version" });
    expect(checkMessage(msg({ ...good, version: "three" }), policy)).toEqual({ ok: false, reason: "unsupported version" });
    expect(checkMessage(msg({ ...good, type: "eval" }), policy)).toEqual({ ok: false, reason: "unknown type" });
  });

  it("property: look-alike origins are always rejected", async () => {
    // @ts-expect-error challenge
    const { checkMessage } = await import("./embeddable-widgets.js");
    const rng = mulberry32(124);
    const tweaks = [(o: string) => o + "/", (o: string) => o + ".evil.test", (o: string) => o.replace("https:", "http:"), (o: string) => o.replace("://", "://x"), (o: string) => o.toUpperCase(), (o: string) => o + ":443"];
    for (let round = 0; round < 100; round++) {
      const origin = policy.origins[rng.int(0, 1)]!;
      const tweaked = tweaks[rng.int(0, tweaks.length - 1)]!(origin);
      expect(checkMessage(msg({ protocol: "acme-widget", version: "3.0", type: "init" }, { origin: tweaked }), policy)).toEqual({ ok: false, reason: "wrong origin" });
    }
  });
});

const SUFFIXES = ["com", "example", "co.uk", "github.io"];
const jar = [
  { name: "session", host: "widget.acme.com", secure: true },
  { name: "chat_shop", host: "widget.acme.com", secure: true, partition: "https://shop.co.uk" },
  { name: "chat_docs", host: "widget.acme.com", secure: true, partition: "https://docs.github.io" },
  { name: "loose", host: "widget.acme.com", secure: false, partition: "https://shop.co.uk" },
  { name: "plain", host: "widget.acme.com", secure: false },
  { name: "other", host: "cdn.acme.com", secure: true },
];

describe("Challenge 2: decide which cookies a request from an embedded widget carries", () => {
  it("sends partitioned cookies only under their own top-level site", async () => {
    // @ts-expect-error challenge
    const { cookiesFor } = await import("./embeddable-widgets.js");
    const at = (topLevel: string, blockThirdParty = true) => cookiesFor(jar, { url: "https://widget.acme.com/api", topLevel, blockThirdParty }, SUFFIXES);
    expect(at("https://www.shop.co.uk/checkout")).toEqual(["chat_shop"]);
    expect(at("https://docs.github.io/guide")).toEqual(["chat_docs"]);
    expect(at("https://blog.github.io/")).toEqual([]);
    expect(at("http://www.shop.co.uk/")).toEqual([]);
    expect(at("https://www.shop.co.uk/", false)).toEqual(["session", "chat_shop", "plain"]);
  });

  it("treats a request under the widget's own site as first party", async () => {
    // @ts-expect-error challenge
    const { cookiesFor } = await import("./embeddable-widgets.js");
    expect(cookiesFor(jar, { url: "https://widget.acme.com/x", topLevel: "https://www.acme.com/", blockThirdParty: true }, SUFFIXES)).toEqual(["session", "plain"]);
    expect(cookiesFor(jar, { url: "http://widget.acme.com/x", topLevel: "http://www.acme.com/", blockThirdParty: true }, SUFFIXES)).toEqual(["plain"]);
    expect(cookiesFor(jar, { url: "https://cdn.acme.com/x", topLevel: "https://acme.com/", blockThirdParty: true }, SUFFIXES)).toEqual(["other"]);
  });

  it("property: with third-party cookies blocked, no unpartitioned cookie crosses sites", async () => {
    // @ts-expect-error challenge
    const { cookiesFor } = await import("./embeddable-widgets.js");
    const rng = mulberry32(1240);
    const tops = ["https://a.shop.co.uk/", "https://shop.co.uk/", "https://x.github.io/", "https://y.github.io/", "https://news.example/", "https://acme.com/"];
    for (let round = 0; round < 100; round++) {
      const topLevel = tops[rng.int(0, tops.length - 1)]!;
      const sent = cookiesFor(jar, { url: "https://widget.acme.com/", topLevel, blockThirdParty: true }, SUFFIXES) as string[];
      if (topLevel !== "https://acme.com/") expect(sent.filter((n) => n === "session" || n === "plain")).toEqual([]);
      expect(sent).not.toContain("loose");
      expect(sent.includes("chat_docs")).toBe(false);
    }
  });
});
