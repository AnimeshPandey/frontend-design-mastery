import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const policy = { publicPaths: ["/public", "/avatars"], corsOrigins: ["https://partner.example"], framePaths: ["/embed"] };
const cross = { site: "cross-site", method: "GET" };

describe("Challenge 1: decide a request with a Fetch Metadata resource isolation policy", () => {
  it("allows same-site, older browsers, navigations, public paths and allowlisted CORS", async () => {
    // @ts-expect-error challenge
    const { isolationPolicy } = await import("./xs-leaks-and-side-channels.js");
    const cases = [
      [{ method: "GET", mode: "no-cors", dest: "script", path: "/api/search" }, true, "no metadata"],
      [{ site: "same-origin", method: "POST", mode: "cors", dest: "empty", path: "/api/x" }, true, "same site"],
      [{ site: "none", method: "GET", mode: "navigate", dest: "document", path: "/inbox" }, true, "same site"],
      [{ ...cross, mode: "navigate", dest: "document", path: "/inbox?q=1" }, true, "navigation"],
      [{ ...cross, mode: "no-cors", dest: "image", path: "/avatars/42.png" }, true, "public path"],
      [{ ...cross, mode: "no-cors", dest: "image", path: "/avatars" }, true, "public path"],
      [{ ...cross, mode: "cors", dest: "empty", path: "/api/contacts", origin: "https://partner.example" }, true, "cors allowlist"],
      [{ ...cross, mode: "navigate", dest: "iframe", path: "/embed/inbox-count" }, true, "embeddable path"],
    ] as const;
    for (const [req, allow, reason] of cases) expect(isolationPolicy(req, policy)).toEqual({ allow, reason });
  });

  it("rejects cross-site subresources, frames, objects, posts and lookalike paths", async () => {
    // @ts-expect-error challenge
    const { isolationPolicy } = await import("./xs-leaks-and-side-channels.js");
    const rejected = [
      { ...cross, mode: "no-cors", dest: "script", path: "/api/search?q=code" },
      { ...cross, mode: "no-cors", dest: "image", path: "/publicity/x.png" },
      { ...cross, mode: "cors", dest: "empty", path: "/api/contacts", origin: "https://evil.example" },
      { ...cross, mode: "navigate", dest: "iframe", path: "/inbox" },
      { ...cross, mode: "navigate", dest: "object", path: "/inbox" },
      { ...cross, mode: "navigate", dest: "embed", path: "/inbox" },
      { site: "cross-site", method: "POST", mode: "navigate", dest: "document", path: "/settings" },
    ];
    for (const req of rejected) expect(isolationPolicy(req, policy)).toEqual({ allow: false, reason: "cross-site" });
  });

  it("property: anything not cross-site is always allowed", async () => {
    // @ts-expect-error challenge
    const { isolationPolicy } = await import("./xs-leaks-and-side-channels.js");
    const rng = mulberry32(128);
    const pick = <T,>(xs: readonly T[]) => xs[rng.int(0, xs.length - 1)]!;
    for (let i = 0; i < 300; i++) {
      const req = { site: pick(["same-origin", "same-site", "none", "cross-site"]), method: pick(["GET", "POST"]), mode: pick(["navigate", "cors", "no-cors"]), dest: pick(["document", "iframe", "script", "image", "empty", "object"]), path: pick(["/a", "/public/b", "/embed", "/api"]) };
      const out = isolationPolicy(req, policy);
      if (req.site !== "cross-site") expect(out.allow).toBe(true);
      expect(typeof out.reason).toBe("string");
    }
  });
});

describe("Challenge 2: list the XS-Leak channels a set of responses exposes", () => {
  it("finds every observable difference", async () => {
    // @ts-expect-error challenge
    const { leakChannels } = await import("./xs-leaks-and-side-channels.js");
    const results = { status: 200, frames: 3, redirected: false, framable: true };
    const none = { status: 404, frames: 0, redirected: true, framable: false };
    expect(leakChannels([results, none])).toEqual(["error events", "frame counting", "redirects", "framing"]);
    expect(leakChannels([results, { ...results, status: 204 }])).toEqual([]);
    expect(leakChannels([results, { ...results, status: 500 }, results])).toEqual(["error events"]);
    expect(leakChannels([results, { ...results, frames: 0 }])).toEqual(["frame counting"]);
    expect(leakChannels([results])).toEqual([]);
    expect(leakChannels([])).toEqual([]);
  });

  it("property: order of responses does not matter and identical responses leak nothing", async () => {
    // @ts-expect-error challenge
    const { leakChannels } = await import("./xs-leaks-and-side-channels.js");
    const rng = mulberry32(1280);
    for (let i = 0; i < 200; i++) {
      const rs = Array.from({ length: rng.int(1, 5) }, () => ({ status: [200, 302, 404, 500][rng.int(0, 3)]!, frames: rng.int(0, 2), redirected: rng.next() < 0.5, framable: rng.next() < 0.5 }));
      expect(leakChannels([...rs].reverse())).toEqual(leakChannels(rs));
      expect(leakChannels(rs.map(() => rs[0]))).toEqual([]);
    }
  });
});
