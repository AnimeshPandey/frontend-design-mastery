import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const rules = { dropKeys: ["password", "authorization", "token"], queryKeys: ["email", "q"] };

describe("Challenge 1: scrub personal data from a telemetry event before it leaves the browser", () => {
  it("drops secret keys, masks emails and replaces ids in URLs", async () => {
    // @ts-expect-error challenge
    const { redactEvent } = await import("./data-residency-in-the-frontend.js");
    const event = {
      message: "Invite failed for ana.silva@example.pt",
      request: { url: "https://app.example.com/users/48213/invoices/0b6f6a1e-5a51-4a9e-9f2c-1d3c4b5a6f70?email=ana%40example.pt&page=2", headers: { Authorization: "Bearer x", accept: "json" } },
      breadcrumbs: [{ category: "nav", to: "/teams/77/settings" }, { category: "form", Password: "hunter2" }],
      tags: { plan: "eu-enterprise", count: 3, ok: true, none: null },
    };
    const copy = JSON.parse(JSON.stringify(event));
    expect(redactEvent(event, rules)).toEqual({
      message: "Invite failed for [email]",
      request: { url: "https://app.example.com/users/:id/invoices/:id?email=%5Bredacted%5D&page=2", headers: { accept: "json" } },
      breadcrumbs: [{ category: "nav", to: "/teams/77/settings" }, { category: "form" }],
      tags: { plan: "eu-enterprise", count: 3, ok: true, none: null },
    });
    expect(event).toEqual(copy);
  });

  it("handles cycles and leaves non-URL strings with numbers alone", async () => {
    // @ts-expect-error challenge
    const { redactEvent } = await import("./data-residency-in-the-frontend.js");
    const a: Record<string, unknown> = { note: "order 12345 shipped", link: "http://x.example/a/123" };
    a.self = a;
    expect(redactEvent(a, rules)).toEqual({ note: "order 12345 shipped", link: "http://x.example/a/:id", self: "[circular]" });
  });

  it("property: no email survives and the output always serializes", async () => {
    // @ts-expect-error challenge
    const { redactEvent } = await import("./data-residency-in-the-frontend.js");
    const rng = mulberry32(127);
    const word = () => Array.from({ length: rng.int(1, 8) }, () => "abcxyz09._-"[rng.int(0, 10)]).join("");
    for (let round = 0; round < 200; round++) {
      const ev = { m: `${word()} ${word()}@${word()}.com ${word()}`, nested: [{ v: `${word()}@ex.io` }, rng.int(0, 9)] };
      const out = JSON.stringify(redactEvent(ev, rules));
      expect(out).not.toMatch(/[^\s"@[\]]+@[^\s"@[\]]+\.[^\s"@[\]]+/);
    }
  });
});

const policy = { region: "eu", hosts: { "app.example.com": "eu", "*.eu.example.com": "eu", "*.us.example.com": "us", "*.example.com": "global", "cdn.vendor.net": "global", "ingest.de.sentry.io": "eu", "*.sentry.io": "us" } };

describe("Challenge 2: check a page's network requests against the residency policy", () => {
  it("flags unknown hosts and personal data sent to other regions", async () => {
    // @ts-expect-error challenge
    const { checkResidency } = await import("./data-residency-in-the-frontend.js");
    const reqs = [
      { url: "https://api.eu.example.com/v1/me", personal: true },
      { url: "https://api.us.example.com/v1/me", personal: true },
      { url: "https://static.example.com/app.js", personal: false },
      { url: "https://login.example.com/lookup", personal: true },
      { url: "https://ingest.de.sentry.io/api/1/envelope", personal: true },
      { url: "https://o1.ingest.sentry.io/api/1/envelope", personal: true },
      { url: "https://tracker.adtech.example/p", personal: false },
      { url: "https://cdn.vendor.net/lib.js", personal: false },
      { url: "https://eu.example.com/", personal: true },
    ];
    expect(checkResidency(reqs, policy)).toEqual([
      { url: "https://api.us.example.com/v1/me", reason: "personal data to us" },
      { url: "https://login.example.com/lookup", reason: "personal data to global" },
      { url: "https://o1.ingest.sentry.io/api/1/envelope", reason: "personal data to us" },
      { url: "https://tracker.adtech.example/p", reason: "unknown host" },
      { url: "https://eu.example.com/", reason: "personal data to global" },
    ]);
  });

  it("property: requests to hosts in the policy's own region never fail", async () => {
    // @ts-expect-error challenge
    const { checkResidency } = await import("./data-residency-in-the-frontend.js");
    const rng = mulberry32(1270);
    for (let round = 0; round < 100; round++) {
      const reqs = Array.from({ length: rng.int(0, 8) }, (_, i) => ({ url: `https://s${i}.api.eu.example.com/x?${rng.int(0, 99)}`, personal: rng.next() < 0.5 }));
      expect(checkResidency(reqs, policy)).toEqual([]);
    }
  });
});
