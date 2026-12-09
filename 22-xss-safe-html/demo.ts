import { result, section, table } from "../lib/demo-format.js";
import { createDomModel } from "./xss-safe-html.js";

const ATTACK = `<img src=x onerror="steal()">`;

const unsafe = createDomModel();
unsafe.renderUnsafeHtml(ATTACK);

const safe = createDomModel();
safe.renderText(ATTACK);

section("SIMULATION: attacker string through innerHTML vs textContent");
section("[1/3] Sink counters");
table(
  ["path", "innerHTML calls", "textContent calls", "script/handler execs"],
  [
    [
      "unsafe innerHTML",
      unsafe.sinks.innerHTMLCalls,
      unsafe.sinks.textContentCalls,
      unsafe.sinks.executedScripts,
    ],
    [
      "safe textContent",
      safe.sinks.innerHTMLCalls,
      safe.sinks.textContentCalls,
      safe.sinks.executedScripts,
    ],
  ],
);
section("[2/3] What changed");
section("  innerHTML parsed markup and ran the onerror handler in the model.");
section("  textContent stored the string as data — zero HTML sink executions.");
section("[3/3] What the numbers mean");
section("  Prefer text sinks for untrusted input; HTML sinks need a trust boundary.");
result([
  `innerHTML execs=${unsafe.sinks.executedScripts}; textContent execs=${safe.sinks.executedScripts}.`,
  "Attacker string via innerHTML → sink executions > 0; textContent path → 0.",
]);
