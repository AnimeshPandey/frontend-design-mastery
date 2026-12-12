import { result, section, table } from "../../../lib/demo-format.js";
import { ESCAPERS, breakouts, createDomModel } from "./xss-safe-html.js";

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
section("[3/3] 6 attack strings in 5 output contexts: how many break out under each escaping approach");
const matrix = ESCAPERS.map((e) => ({ how: e.how, counts: breakouts(e.esc) }));
table(
  ["escaping", "text", "quoted attribute", "unquoted attribute", "href", "script string", "total of 30"],
  matrix.map((r) => [r.how, ...r.counts.map(String), String(r.counts.reduce((a, b) => a + b, 0))]),
);
result([
  `innerHTML execs=${unsafe.sinks.executedScripts}; textContent execs=${safe.sinks.executedScripts}.`,
  "Attacker string via innerHTML → sink executions > 0; textContent path → 0.",
  `30 placements: no escaping let ${matrix[0]!.counts.reduce((a, b) => a + b, 0)} break out; escaping < > & only ${matrix[1]!.counts.reduce((a, b) => a + b, 0)}; full HTML escaping ${matrix[2]!.counts.reduce((a, b) => a + b, 0)}, all in unquoted attributes and href; an encoder per context ${matrix[3]!.counts.reduce((a, b) => a + b, 0)}.`,
]);
