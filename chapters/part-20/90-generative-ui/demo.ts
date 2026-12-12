import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { FAULTS, agentReply, elements, executable, missingAlt, renderCatalog, renderInnerHtml, renderSpread } from "./generative-ui.js";
import type { Node } from "./generative-ui.js";

const rng = mulberry32(90);
const replies = Array.from({ length: 400 }, () => agentReply(rng));
const faulty = replies.filter((r) => r.faults.length).length;
section(`MODEL: ${replies.length} agent replies, each a support card built from a component catalog; ${faulty} have at least one fault (illustrative rates)`);

const notes = (html: string, warnings: string[] = []) => [...warnings, ...(html.includes("&#60;img") ? ["markup escaped, shown as text"] : [])].join(", ");
type Verdict = { lost: boolean; exec: boolean; fallback: number; size: number; note: string; alt?: boolean };
const STRATEGIES: [string, (t: Node) => Verdict][] = [
  ["agent writes HTML, app sets innerHTML", (t) => {
    const h = renderInnerHtml(t);
    return { lost: false, exec: executable(h), fallback: 0, size: elements(h), note: "", alt: missingAlt(h) };
  }],
  ["JSON tree, props copied onto elements", (t) => {
    try {
      const h = renderSpread(t);
      return { lost: false, exec: executable(h), fallback: 0, size: elements(h), note: notes(h), alt: missingAlt(h) };
    } catch (e) {
      return { lost: true, exec: false, fallback: 0, size: 0, note: (e as Error).message };
    }
  }],
  ["catalog and schema, reject the message", (t) => {
    const r = renderCatalog(t, "reject message");
    return { lost: r.lost, exec: executable(r.html), fallback: 0, size: elements(r.html), note: notes(r.html, r.warnings) };
  }],
  ["catalog and schema, fall back per node", (t) => {
    const r = renderCatalog(t, "fallback per node");
    return { lost: false, exec: executable(r.html), fallback: r.degraded, size: elements(r.html), note: notes(r.html, r.warnings) };
  }],
];

section("[1/2] Four ways to render the same replies");
const verdicts = STRATEGIES.map(([name, f]) => [name, replies.map((r) => f(r.tree))] as const);
table(
  ["renderer", "replies shown", "replies lost", "replies that run attacker code", "nodes shown as fallback", "largest reply (elements)"],
  verdicts.map(([name, v]) => [name, v.filter((x) => !x.lost).length, v.filter((x) => x.lost).length, v.filter((x) => x.exec).length, v.reduce((n, x) => n + x.fallback, 0), Math.max(...v.map((x) => x.size)).toLocaleString("en-US")]),
);

section("[2/2] One fault at a time");
const solo = (fault: string) => {
  const r = mulberry32(fault.length * 7919);
  for (;;) {
    const x = agentReply(r);
    if (x.faults.length === 1 && x.faults[0] === fault) return x.tree;
  }
};
const describe = (v: Verdict) => (v.lost ? (v.note ? `blank: ${v.note}` : "replaced by an error") : v.exec ? "runs attacker code" : v.fallback ? `${v.fallback} node shown as fallback` : v.note ? v.note : v.alt ? "image has no alt text" : v.size > 1000 ? `${v.size.toLocaleString("en-US")} elements` : "renders");
table(
  ["fault", "innerHTML", "props copied", "catalog, reject", "catalog, per node"],
  FAULTS.map(([f]) => [f, ...STRATEGIES.map(([, s]) => describe(s(solo(f))))]),
);

const [inner, spread, reject, perNode] = verdicts.map(([, v]) => v);
result([
  `setting the agent's HTML as innerHTML shows all ${replies.length} replies, and ${inner!.filter((x) => x.exec).length} of them run attacker code; copying props onto elements loses ${spread!.filter((x) => x.lost).length} replies to a crash and still runs attacker code in ${spread!.filter((x) => x.exec).length}.`,
  `a component catalog with a props schema runs no attacker code; rejecting the whole message loses ${reject!.filter((x) => x.lost).length} replies, while falling back per node shows all ${replies.length} with ${perNode!.reduce((n, x) => n + x.fallback, 0)} nodes replaced by a plain fallback.`,
]);
