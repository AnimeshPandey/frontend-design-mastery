import { describe, expect, it } from "vitest";
import {
  createTtHtmlSink,
  createTrustedTypesPolicy,
  evaluateScript,
  parseCsp,
} from "./csp-and-trusted-types.js";

describe("CSP evaluator", () => {
  it("blocks inline scripts without nonce or unsafe-inline", () => {
    const policy = parseCsp("script-src 'self'");
    expect(evaluateScript(policy, { kind: "inline" }).allowed).toBe(false);
  });

  it("allows nonced inline and self external", () => {
    const policy = parseCsp("script-src 'self' 'nonce-n1'");
    expect(
      evaluateScript(policy, { kind: "inline", nonce: "n1" }).allowed,
    ).toBe(true);
    expect(
      evaluateScript(policy, { kind: "external", source: "/main.js" }).allowed,
    ).toBe(true);
  });
});

describe("Trusted Types sink", () => {
  it("rejects string assignment when enforced", () => {
    const sink = createTtHtmlSink(true);
    expect(() => sink.assign("<b>x</b>")).toThrow();
    expect(sink.rejected).toBe(1);
    const tt = createTrustedTypesPolicy("default");
    sink.assign(tt.createHTML("<b>x</b>"));
    expect(sink.assignments).toBe(1);
  });
});
