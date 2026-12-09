import { result, section, table } from "../lib/demo-format.js";
import { simulateCrp } from "./critical-rendering-path.js";

const withBlockingCss = simulateCrp([
  { url: "/", type: "html", startMs: 0, durationMs: 100 },
  { url: "/app.css", type: "css", startMs: 10, durationMs: 200 },
  { url: "/app.js", type: "js", startMs: 10, durationMs: 50, scriptMode: "async" },
]);

const noCss = simulateCrp([
  { url: "/", type: "html", startMs: 0, durationMs: 100 },
  { url: "/app.js", type: "js", startMs: 10, durationMs: 50, scriptMode: "async" },
]);

const deferOnly = simulateCrp([
  { url: "/", type: "html", startMs: 0, durationMs: 100 },
  { url: "/app.css", type: "css", startMs: 10, durationMs: 80 },
  { url: "/app.js", type: "js", startMs: 10, durationMs: 150, scriptMode: "defer" },
]);

section("SIMULATION: HTML 100 ms parse; CSS and script modes compared");
section("[1/3] First paint under three resource graphs");
table(
  ["scenario", "FCP ms", "parse end"],
  [
    ["blocking CSS 200 ms + async JS", withBlockingCss.fcpMs, withBlockingCss.parseEndMs],
    ["no CSS, async JS only", noCss.fcpMs, noCss.parseEndMs],
    ["CSS 80 ms + defer JS 150 ms", deferOnly.fcpMs, deferOnly.parseEndMs],
  ],
);
section("[2/3] What changed");
section("  Blocking CSS pushed FCP to the CSS finish time, not HTML parse end.");
section("  Async JS did not delay FCP; defer runs after parse and does not own FCP.");
section("[3/3] What the numbers mean");
section("  Render-blocking CSS sits on the critical path to first paint.");
result([
  `blocking CSS → FCP ${withBlockingCss.fcpMs} ms; without CSS → FCP ${noCss.fcpMs} ms.`,
  "CSS delays first paint; async scripts do not.",
]);
