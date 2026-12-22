import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { TRACKING, el, inheritedFromHost, pageRulesReaching, pickerSession, styleCost, track, type El, type Rule } from "./web-components-and-shadow-dom.js";

const PAGE_CSS: Rule[] = [
  { selector: "body", props: ["color", "font-family", "line-height"] },
  { selector: "*", props: ["box-sizing"] },
  { selector: "button", props: ["padding", "border", "background"] },
  { selector: "input", props: ["width", "border"] },
  { selector: "table", props: ["width", "border-collapse"] },
  { selector: "td", props: ["padding"] },
  { selector: "h2", props: ["margin", "font-size"] },
  { selector: "span", props: ["display"] },
  { selector: "p", props: ["margin"] },
  { selector: "a", props: ["color", "text-decoration"] },
  { selector: ".title", props: ["font-weight", "text-transform"] },
  { selector: ".icon", props: ["width", "height"] },
  { selector: ".active", props: ["outline"] },
  { selector: ".hidden", props: ["display"] },
  { selector: ".error", props: ["color"] },
  { selector: "main button", props: ["min-width"] },
  { selector: ".page h2", props: ["border-bottom"] },
  { selector: ".card .title", props: ["font-size"] },
  { selector: ".sidebar a", props: ["padding"] },
  { selector: "header h2", props: ["letter-spacing"] },
  { selector: "form input", props: ["margin"] },
  { selector: "ul", props: ["list-style"] },
  { selector: "img", props: ["max-width"] },
  { selector: "label", props: ["display"] },
  { selector: "footer p", props: ["font-size"] },
  { selector: "date-picker", props: ["display"] },
];

const build = (root: "none" | "open" | "closed") => {
  const body = el("body");
  const card = el("div", ["card"], el("main", ["page"], body));
  const host: El = { ...el("date-picker", [], card), shadowRoot: root !== "none", closed: root === "closed" };
  const header = el("header", [], host);
  const grid = el("table", [], host);
  const row = el("tr", [], grid);
  const footer = el("footer", [], host);
  const internals = [
    header, el("button", ["nav"], header), el("h2", ["title"], header), el("button", ["nav"], header),
    grid, row, el("td", ["day"], row), el("td", ["day", "active"], row),
    footer, el("input", [], footer), el("span", ["icon"], footer),
  ];
  return { host, internals, controls: { nav: internals[1]!, day: internals[6]!, input: internals[9]! } };
};

const designs = [
  { name: "light DOM (plain custom element)", ...build("none") },
  { name: "shadow root", ...build("open") },
];
const reach = designs.map((d) => ({ name: d.name, rules: pageRulesReaching(PAGE_CSS, d.internals), inherited: inheritedFromHost(PAGE_CSS, d.host) }));

section(`MODEL: a <date-picker> with ${designs[0]!.internals.length} internal elements, inside a page with ${PAGE_CSS.length} global CSS rules`);
section("[1/3] Which page rules reach the component's insides");
table(
  ["design", "page rules matching internal elements", "inherited properties from the page"],
  reach.map((r) => [r.name, r.rules.length, r.inherited.join(", ")]),
);
section(`  leaking into light DOM: ${reach[0]!.rules.map((r) => r.selector).join(", ")}`);

const INSTANCES = 500;
const CSS_BYTES = 1_000;
const costs = (["style element per instance", "one adopted stylesheet"] as const).map((s) => ({ s, ...styleCost(s, INSTANCES, CSS_BYTES) }));
section(`[2/3] ${INSTANCES} date pickers on one page, each with ${CSS_BYTES.toLocaleString("en-US")} bytes of component CSS`);
table(
  ["strategy", "stylesheets parsed", "CSS text held"],
  costs.map((c) => [c.s, c.sheets, `${(c.bytes / 1000).toFixed(0)} KB`]),
);

const SESSION = pickerSession(mulberry32(69), 60);
const typed = SESSION.filter((e) => e.type === "change").length;
const tracked = TRACKING.map((t) => ({ how: t.how, ...track(build(t.root).controls, SESSION, t) }));
section(`[3/3] A page analytics listener on document during ${SESSION.length} events from one date picker (${typed} typed dates)`);
table(
  ["design and what the listener reads", "events reaching document", "reported as the control used", "typed dates seen (change)"],
  tracked.map((r) => [r.how, r.seen, r.named, r.commits]),
);

result([
  `${reach[0]!.rules.length} of ${PAGE_CSS.length} page rules leak into a light-DOM component and ${reach[1]!.rules.length} into a shadow root; ${reach[1]!.inherited.length} inherited properties (${reach[1]!.inherited.join(", ")}) still cross, by design.`,
  `${INSTANCES} instances parse ${costs[0]!.sheets} stylesheets (${costs[0]!.bytes / 1000} KB) with a style element each, ${costs[1]!.sheets} (${costs[1]!.bytes / 1000} KB) with one adopted stylesheet.`,
  `analytics on document: light DOM sees all ${tracked[0]!.seen} events; a shadow root lets ${tracked[1]!.seen} through with ${tracked[1]!.named} naming the control (${tracked[2]!.named} via composedPath on an open root, ${tracked[3]!.named} on a closed one) and ${tracked[1]!.commits} of ${typed} typed dates, ${tracked[4]!.commits} once the host re-dispatches change.`,
]);
