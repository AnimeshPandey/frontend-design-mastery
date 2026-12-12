import { describe, expect, it } from "vitest";
import { SCRIPTS } from "./privacy-and-consent-architecture.js";

describe("Challenge 1 — consent-gated loader", () => {
  it("loads each allowed script once, honours Global Privacy Control, and reports what withdrawal leaves behind", async () => {
    // @ts-expect-error challenge
    const { createConsentLoader } = await import("./privacy-and-consent-architecture.js");
    const loaded: string[] = [];
    const loader = createConsentLoader({ scripts: SCRIPTS, load: (name: string) => loaded.push(name), gpc: true });
    expect(loaded).toEqual(["app bundle", "consent manager", "error monitoring"]);
    expect(loader.setConsent(["analytics", "marketing"])).toEqual(["analytics", "session replay"]);
    expect(loader.setConsent(["analytics", "personalization", "marketing"])).toEqual(["A/B testing", "recommendations"]);
    expect(loaded.length).toBe(7);
    expect(loader.withdraw("analytics")).toEqual({ deleteCookies: ["an_id", "an_session", "replay_id"], reloadRequired: true });
    expect(loader.withdraw("marketing")).toEqual({ deleteCookies: ["ad_click", "rt_uid", "aff_ref"], reloadRequired: false });
    expect(loader.setConsent(["analytics"])).toEqual([]);
    const noGpc: string[] = [];
    createConsentLoader({ scripts: SCRIPTS, load: (n: string) => noGpc.push(n), gpc: false }).setConsent(["marketing"]);
    expect(noGpc.slice(3)).toEqual(["ad pixel", "retargeting tag", "affiliate tracker"]);
  });
});

describe("Challenge 2 — storage lifetime audit", () => {
  it("flags undeclared cookies, cookies set without consent and lifetimes over the limit", async () => {
    // @ts-expect-error challenge
    const { auditStorage } = await import("./privacy-and-consent-architecture.js");
    const findings = auditStorage({
      cookies: [
        { name: "session", maxAgeDays: 0 },
        { name: "an_id", maxAgeDays: 730 },
        { name: "ad_click", maxAgeDays: 90 },
        { name: "mystery", maxAgeDays: 30 },
        { name: "consent", maxAgeDays: 395 },
        { name: "rt_uid", maxAgeDays: 400 },
      ],
      declared: { session: "necessary", consent: "necessary", an_id: "analytics", ad_click: "marketing", rt_uid: "marketing" },
      limits: { necessary: 395, analytics: 395, personalization: 180, marketing: 90 },
      consent: ["necessary", "analytics"],
    });
    expect(findings).toEqual([
      { name: "ad_click", problem: "set without consent" },
      { name: "an_id", problem: "lifetime over limit" },
      { name: "mystery", problem: "undeclared" },
      { name: "rt_uid", problem: "lifetime over limit" },
      { name: "rt_uid", problem: "set without consent" },
    ]);
  });
});
