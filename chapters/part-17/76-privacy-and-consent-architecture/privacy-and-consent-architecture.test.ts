import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CONSENT_STORES, SCRIPTS, campaign, frames, rememberRun, visit, type Category } from "./privacy-and-consent-architecture.js";

const all: Category[] = ["necessary", "analytics", "personalization", "marketing"];

describe("script loading", () => {
  it("runs every optional script before the choice when nothing is gated", () => {
    const r = visit(new Set(["necessary"]), "everything on page load");
    expect(r.beforeChoice).toBe(SCRIPTS.filter((s) => s.category !== "necessary").length);
    expect(r.refusedRan).toBe(7);
  });

  it("property: a default-deny loader runs exactly the necessary scripts plus the accepted ones", () => {
    for (let seed = 0; seed < 50; seed++) {
      for (const choice of campaign(mulberry32(seed), 50)) {
        const r = visit(choice, "consent-gated loader, default deny");
        expect([r.beforeChoice, r.refusedRan, r.cookiesWithoutConsent]).toEqual([0, 0, 0]);
        const partial = visit(choice, "only marketing waits for consent");
        const naive = visit(choice, "everything on page load");
        expect(partial.refusedRan).toBeLessThanOrEqual(naive.refusedRan);
      }
    }
  });
});

describe("frames", () => {
  it("placeholders keep every optional frame quiet; accepting everything leaves nothing to block", () => {
    expect(frames(new Set(["necessary"]), "click-to-load placeholder until consent").trackingWithoutConsent).toBe(0);
    expect(frames(new Set(all), "consent cookie on the top page only").trackingWithoutConsent).toBe(0);
    expect(frames(new Set(["necessary"]), "consent sent to frames by postMessage")).toEqual({ informed: 2, trackingWithoutConsent: 2 });
  });
});

describe("remembering the choice", () => {
  it("counts banners per visitor and visits that run optional scripts on a choice over 6 months old", () => {
    const back = [
      { capped: true, granted: true, days: [0, 5, 13, 200] },
      { capped: false, granted: true, days: [0, 100, 190, 200] },
      { capped: false, granted: false, days: [0, 190] },
    ];
    expect(CONSENT_STORES.map((s) => rememberRun(back, s))).toEqual([
      { cappedBanners: 4, otherBanners: 3, stale: 0 },
      { cappedBanners: 3, otherBanners: 1, stale: 2 },
      { cappedBanners: 3, otherBanners: 2, stale: 0 },
      { cappedBanners: 2, otherBanners: 2, stale: 0 },
    ]);
  });
});
