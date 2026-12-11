import { describe, expect, it } from "vitest";
import { PAGE, fixed, type Resource } from "./cross-origin-isolation.js";

describe("Challenge 1 — header evaluator", () => {
  it("parses COOP and COEP the way the browser does and reports isolation", async () => {
    // @ts-expect-error challenge
    const { evaluateHeaders } = await import("./cross-origin-isolation.js");
    expect(evaluateHeaders({ "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" })).toEqual({ coop: "same-origin", coep: "require-corp", isolated: true });
    expect(evaluateHeaders({ "cross-origin-opener-policy": ' same-origin; report-to="coop"', "CROSS-ORIGIN-EMBEDDER-POLICY": 'credentialless;report-to="coep"' })).toEqual({ coop: "same-origin", coep: "credentialless", isolated: true });
    expect(evaluateHeaders({ "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy-Report-Only": "require-corp" })).toEqual({ coop: "same-origin", coep: "unsafe-none", isolated: false });
    expect(evaluateHeaders({ "Cross-Origin-Opener-Policy": "same-origin-allow-popups", "Cross-Origin-Embedder-Policy": "require-corp" }).isolated).toBe(false);
    expect(evaluateHeaders({ "Cross-Origin-Opener-Policy": "same_origin", "Cross-Origin-Embedder-Policy": "require-corp" })).toEqual({ coop: "unsafe-none", coep: "require-corp", isolated: false });
    expect(evaluateHeaders({})).toEqual({ coop: "unsafe-none", coep: "unsafe-none", isolated: false });
  });
});

describe("Challenge 2 — isolation plan", () => {
  it("picks the COEP mode with the fewest problems and lists a fix for each one left", async () => {
    // @ts-expect-error challenge
    const { planIsolation } = await import("./cross-origin-isolation.js");
    expect(planIsolation(PAGE)).toEqual({ coep: "credentialless", blockers: [{ name: "video player iframe", fix: "add the credentialless attribute to the iframe" }] });
    expect(planIsolation(fixed(PAGE))).toEqual({ coep: "require-corp", blockers: [] });
    const gated: Resource[] = [
      { name: "account badge", kind: "img", site: "cross-site", mode: "no-cors", cors: false, needsCredentials: true },
      { name: "own CDN logo", kind: "img", site: "same-site", mode: "no-cors", cors: false, corp: "same-site" },
    ];
    expect(planIsolation(gated)).toEqual({ coep: "require-corp", blockers: [{ name: "account badge", fix: "send Cross-Origin-Resource-Policy: cross-origin" }] });
    const mixed: Resource[] = [
      { name: "font", kind: "font", site: "cross-site", mode: "cors", cors: false },
      { name: "logo", kind: "img", site: "same-site", mode: "no-cors", cors: false },
    ];
    expect(planIsolation(mixed)).toEqual({ coep: "credentialless", blockers: [{ name: "font", fix: "send CORS headers" }] });
  });
});
