import { result, section, table } from "../../../lib/demo-format.js";
import { FRAME_SETUPS, createIframeModel, frameAudit } from "./iframe-isolation.js";

const locked = createIframeModel();
locked.setSandbox([]); // no allow-scripts
const blocked = locked.runScript();

const open = createIframeModel();
open.setSandbox(["allow-scripts"]);
const ran = open.runScript();

const noCheck = createIframeModel();
for (let i = 0; i < 10; i++) {
  noCheck.postMessage(
    { data: "x", origin: i % 2 === 0 ? "https://evil.test" : "https://app.example" },
    { checkOrigin: false, allowedOrigin: "https://app.example" },
  );
}

const checked = createIframeModel();
for (let i = 0; i < 10; i++) {
  checked.postMessage(
    { data: "x", origin: i % 2 === 0 ? "https://evil.test" : "https://app.example" },
    { checkOrigin: true, allowedOrigin: "https://app.example" },
  );
}

section("SIMULATION: sandbox scripts + postMessage origin checks");
section("[1/3] Sandbox");
table(
  ["sandbox", "script ran", "reason"],
  [
    ["(none)", String(blocked.ran), blocked.reason],
    ["allow-scripts", String(ran.ran), ran.reason],
  ],
);
section("[2/3] postMessage");
table(
  ["checkOrigin", "accepted", "rejected", "spoofAccepted"],
  [
    ["false", noCheck.accepted(), noCheck.rejected(), noCheck.spoofAccepted()],
    ["true", checked.accepted(), checked.rejected(), checked.spoofAccepted()],
  ],
);
section("[3/3] A third-party chat widget, six ways to embed it: what hostile widget code can do");
const frames = FRAME_SETUPS.map((x) => ({ how: x.how, ...frameAudit(x) }));
table(
  ["origin and sandbox", "attacks possible (of 6)", "sandbox removable", "widget works (script, own storage, login popup)"],
  frames.map((r) => [r.how, String(r.attacks.length), r.escapes ? "yes" : "no", r.widgetWorks ? "yes" : "no"]),
);
result([
  `scripts blocked=${!blocked.ran}; spoofAccepted no-check=${noCheck.spoofAccepted()} check=${checked.spoofAccepted()}.`,
  "iframe isolation: sandbox + verify event.origin.",
  `attacks: own origin ${frames[0]!.attacks.length} with or without sandbox (${frames[1]!.attacks.length}); separate origin ${frames[2]!.attacks.length}, sandboxed ${frames[3]!.attacks.length} with the widget working; allow-scripts alone ${frames[4]!.attacks.length} but the widget ${frames[4]!.widgetWorks ? "works" : "breaks"}.`,
]);
