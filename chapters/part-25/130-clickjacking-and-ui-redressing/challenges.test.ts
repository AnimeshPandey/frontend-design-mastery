import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const me = "https://app.example";

describe("Challenge 1: decide whether the browser renders a framed page", () => {
  it("lets frame-ancestors win over X-Frame-Options and checks every ancestor", async () => {
    // @ts-expect-error challenge
    const { frameDecision } = await import("./clickjacking-and-ui-redressing.js");
    const cases = [
      [{}, ["https://evil.example"], "allowed"],
      [{ xFrameOptions: "DENY" }, [], "allowed"],
      [{ xFrameOptions: "DENY" }, [me], "blocked"],
      [{ xFrameOptions: "sameorigin" }, [me, me], "allowed"],
      [{ xFrameOptions: "SAMEORIGIN" }, [me, "https://evil.example"], "blocked"],
      [{ xFrameOptions: "ALLOW-FROM https://partner.example" }, ["https://evil.example"], "allowed"],
      [{ xFrameOptions: "DENY", csp: "default-src 'self'; frame-ancestors https://partner.example" }, ["https://partner.example"], "allowed"],
      [{ csp: "frame-ancestors 'none'" }, [me], "blocked"],
      [{ csp: "frame-ancestors 'self' https://*.partner.example" }, ["https://shop.partner.example", me], "allowed"],
      [{ csp: "frame-ancestors 'self' https://*.partner.example" }, ["https://partner.example"], "blocked"],
      [{ csp: "frame-ancestors https:" }, ["http://plain.example"], "blocked"],
      [{ csp: "frame-ancestors https:" }, ["https://any.example"], "allowed"],
      [{ csp: "script-src 'self'", xFrameOptions: "DENY" }, [me], "blocked"],
      [{ csp: "frame-ancestors https://partner.example:8443" }, ["https://partner.example"], "blocked"],
    ] as const;
    for (const [headers, ancestors, want] of cases) expect([headers, ancestors, frameDecision(headers, me, ancestors)]).toEqual([headers, ancestors, want]);
  });

  it("property: a page with no ancestors is never blocked, and 'none' blocks any ancestor", async () => {
    // @ts-expect-error challenge
    const { frameDecision } = await import("./clickjacking-and-ui-redressing.js");
    const rng = mulberry32(130);
    const origins = [me, "https://a.example", "http://b.example", "https://x.partner.example"];
    for (let i = 0; i < 200; i++) {
      const ancestors = Array.from({ length: rng.int(1, 3) }, () => origins[rng.int(0, 3)]!);
      expect(frameDecision({ csp: "frame-ancestors 'none'", xFrameOptions: "SAMEORIGIN" }, me, ancestors)).toBe("blocked");
      expect(frameDecision({ csp: "frame-ancestors 'none'" }, me, [])).toBe("allowed");
    }
  });
});

describe("Challenge 2: accept clicks on a sensitive button only after a gesture", () => {
  it("stops a double-click swap and lets people without a mouse confirm with a second click", async () => {
    // @ts-expect-error challenge
    const { gestureGate } = await import("./clickjacking-and-ui-redressing.js");
    const opts = { minGapMs: 500 };
    expect(gestureGate([{ t: 0, type: "focus" }, { t: 40, type: "click" }], opts)).toEqual({ accepted: [], prompted: [40] });
    expect(gestureGate([{ t: 0, type: "focus" }, { t: 40, type: "click" }, { t: 150, type: "click" }], opts)).toEqual({ accepted: [], prompted: [40] });
    expect(gestureGate([{ t: 0, type: "focus" }, { t: 300, type: "pointermove" }, { t: 900, type: "click" }], opts)).toEqual({ accepted: [900], prompted: [] });
    expect(gestureGate([{ t: 0, type: "focus" }, { t: 2000, type: "click" }, { t: 3500, type: "click" }], opts)).toEqual({ accepted: [3500], prompted: [2000] });
    expect(gestureGate([{ t: 0, type: "keydown" }, { t: 10, type: "focus" }, { t: 20, type: "click" }, { t: 30, type: "focus" }, { t: 900, type: "click" }], opts)).toEqual({ accepted: [], prompted: [20, 900] });
    expect(gestureGate([{ t: 0, type: "focus" }, { t: 5, type: "keydown" }, { t: 6, type: "click" }, { t: 7, type: "click" }], opts)).toEqual({ accepted: [6, 7], prompted: [] });
  });

  it("property: with no gesture events, no click within minGapMs of the first click after focus is ever accepted", async () => {
    // @ts-expect-error challenge
    const { gestureGate } = await import("./clickjacking-and-ui-redressing.js");
    const rng = mulberry32(1300);
    for (let i = 0; i < 200; i++) {
      let t = 0;
      const events = [{ t: 0, type: "focus" }, ...Array.from({ length: rng.int(1, 4) }, () => ({ t: (t += rng.int(1, 120)), type: "click" }))];
      const out = gestureGate(events, { minGapMs: 500 });
      expect(out.accepted).toEqual([]);
      expect(out.prompted).toEqual([events[1]!.t]);
    }
  });
});
