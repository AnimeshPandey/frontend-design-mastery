import { result, section, table } from "../lib/demo-format.js";
import {
  createTtHtmlSink,
  createTrustedTypesPolicy,
  evaluateScript,
  parseCsp,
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
section("[3/3] What the numbers mean");
section("  CSP blocks inline/unowned scripts; Trusted Types rejects string HTML sinks.");
result([
  `inline blocked=${!inline.allowed}; string sink rejected=${stringRejected}; TrustedHTML assigns=${sink.assignments}.`,
  "Strict CSP blocks inline scripts; string→HTML sink throws under Trusted Types.",
]);
