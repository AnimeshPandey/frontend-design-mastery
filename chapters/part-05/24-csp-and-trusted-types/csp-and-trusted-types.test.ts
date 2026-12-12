import { describe, expect, it } from "vitest";
import {
  createTtHtmlSink,
  createTrustedTypesPolicy,
  evaluateScript,
  parseCsp,
  POLICY_SHAPES,
  loadRuns,
  policyAudit,
} from "./csp-and-trusted-types.js";
import { mulberry32 } from "../../../lib/rng.js";
import type { ScriptAttempt } from "./csp-and-trusted-types.js";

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

describe("property: adding a source never blocks what was allowed", () => {
  const values = ["'self'", "'unsafe-inline'", "'unsafe-eval'", "'nonce-abc'", "https://cdn.example", "https://evil.example"];
  const attempts: ScriptAttempt[] = [
    { kind: "eval" },
    { kind: "inline" },
    { kind: "inline", nonce: "abc" },
    { kind: "inline", nonce: "xyz" },
    { kind: "external", source: "/app.js" },
    { kind: "external", source: "https://cdn.example/lib.js" },
    { kind: "external", source: "https://other.example/x.js" },
  ];
  it("for random script-src lists, decisions are monotone and eval needs 'unsafe-eval'", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const list = values.filter(() => rng.next() < 0.4);
      const more = [...list, values[rng.int(0, values.length - 1)]!];
      const before = parseCsp(`default-src 'none'; script-src ${list.join(" ")}`);
      const after = parseCsp(`default-src 'none'; script-src ${more.join(" ")}`);
      for (const a of attempts) {
        if (evaluateScript(before, a).allowed) expect(evaluateScript(after, a).allowed).toBe(true);
      }
      expect(evaluateScript(before, { kind: "eval" }).allowed).toBe(list.includes("'unsafe-eval'"));
      const sink = createTtHtmlSink(true);
      const policy = createTrustedTypesPolicy("p");
      expect(() => sink.assign(`<b>${seed}</b>`)).toThrow();
      sink.assign(policy.createHTML(`<b>${seed}</b>`));
      expect([sink.assignments, sink.rejected]).toEqual([1, 1]);
    }
  });
});

describe("policyAudit", () => {
  it("counts attacks that run and legitimate scripts blocked per policy shape", () => {
    expect(POLICY_SHAPES.map((p) => [policyAudit(p).attacksRun.length, policyAudit(p).legitBlocked.length])).toEqual([
      [4, 0],
      [2, 1],
      [1, 1],
      [0, 1],
      [1, 0],
    ]);
  });

  it("lets a nonced script follow an injected base unless base-uri is set", () => {
    const moved = { what: "moved", kind: "src" as const, url: "/app.js", nonced: true, baseTo: "https://evil.example/" };
    expect(loadRuns(POLICY_SHAPES[2]!, moved)).toBe(true);
    expect(loadRuns(POLICY_SHAPES[3]!, moved)).toBe(false);
    expect(loadRuns(POLICY_SHAPES[1]!, moved)).toBe(false);
  });
});
