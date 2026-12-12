import { result, section, table } from "../../../lib/demo-format.js";
import {
  createTtHtmlSink,
  createTrustedTypesPolicy,
  evaluateScript,
  parseCsp,
  POLICY_SHAPES,
  policyAudit,
} from "./csp-and-trusted-types.js";

const policy = parseCsp(
  "default-src 'self'; script-src 'self' 'nonce-abc123'; object-src 'none'",
);

const inline = evaluateScript(policy, { kind: "inline" });
const nonced = evaluateScript(policy, { kind: "inline", nonce: "abc123" });
const external = evaluateScript(policy, {
  kind: "external",
  source: "https://evil.example/x.js",
});
const selfScript = evaluateScript(policy, {
  kind: "external",
  source: "/app.js",
});

const sink = createTtHtmlSink(true);
const tt = createTrustedTypesPolicy("default", (s) =>
  s.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ""),
);
let stringRejected = false;
try {
  sink.assign("<img onerror=1 src=x>");
} catch {
  stringRejected = true;
}
sink.assign(tt.createHTML("<b>ok</b>"));

section("SIMULATION: strict CSP + Trusted Types HTML sink");
section("[1/3] Script attempts under CSP");
table(
  ["attempt", "allowed", "reason"],
  [
    ["inline (no nonce)", String(inline.allowed), inline.reason],
    ["inline with nonce", String(nonced.allowed), nonced.reason],
    ["external evil host", String(external.allowed), external.reason],
    ["external /app.js", String(selfScript.allowed), selfScript.reason],
  ],
);
section("[2/3] Trusted Types sink");
table(
  ["assignment", "rejected", "accepted"],
  [
    ["raw string → innerHTML", String(stringRejected), String(sink.assignments === 0 && stringRejected)],
    ["TrustedHTML → innerHTML", "false", String(sink.assignments === 1)],
  ],
);
section("[3/3] Five policy shapes against 7 attacks and 5 legitimate scripts");
const audits = POLICY_SHAPES.map((p) => ({ how: p.how, ...policyAudit(p) }));
table(
  ["script-src shape", "attacks that run (of 7)", "legitimate scripts blocked (of 5)", "what gets through"],
  audits.map((r) => [r.how, String(r.attacksRun.length), String(r.legitBlocked.length), r.attacksRun.join("; ") || "-"]),
);
result([
  `inline blocked=${!inline.allowed}; string sink rejected=${stringRejected}; TrustedHTML assigns=${sink.assignments}.`,
  "Strict CSP blocks inline scripts; string→HTML sink throws under Trusted Types.",
  `attacks that ran: allowlist + 'unsafe-inline' ${audits[0]!.attacksRun.length}, allowlist ${audits[1]!.attacksRun.length}, nonce ${audits[2]!.attacksRun.length}, nonce + base-uri ${audits[3]!.attacksRun.length} (blocking ${audits[3]!.legitBlocked.length} legitimate script), nonce + strict-dynamic + base-uri ${audits[4]!.attacksRun.length} (blocking ${audits[4]!.legitBlocked.length}).`,
]);
