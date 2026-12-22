import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { TRACKING, el, inheritedFromHost, inShadowTree, matches, pageRulesReaching, seenByDocument, styleCost, track, type El, type Interaction } from "./web-components-and-shadow-dom.js";

describe("selector matching", () => {
  const body = el("body");
  const main = el("main", ["page"], body);
  const h2 = el("h2", ["title", "big"], el("section", [], main));

  it("matches tag, class, compound and descendant selectors", () => {
    expect(["h2", ".title", "h2.title.big", "*", "main h2", ".page .title", "body section h2"].map((s) => matches(h2, s))).toEqual(Array(7).fill(true));
    expect(["p", ".small", "h2.small", "aside h2", "h2 main"].map((s) => matches(h2, s))).toEqual(Array(5).fill(false));
  });

  it("keeps page rules out of a shadow tree but not out of light DOM", () => {
    const host: El = { ...el("x-card", [], main), shadowRoot: true };
    const inner = el("h2", ["title"], host);
    const light = el("h2", ["title"], el("x-card", [], main));
    expect([inShadowTree(inner), inShadowTree(light)]).toEqual([true, false]);
    const rules = [{ selector: ".title", props: ["color"] }, { selector: "body", props: ["color", "margin"] }];
    expect(pageRulesReaching(rules, [inner])).toEqual([]);
    expect(pageRulesReaching(rules, [light])).toHaveLength(1);
    expect(inheritedFromHost(rules, host)).toEqual(["color"]);
  });

  it("counts parsed stylesheets per strategy", () => {
    expect(styleCost("style element per instance", 3, 10)).toEqual({ sheets: 3, bytes: 30 });
    expect(styleCost("one adopted stylesheet", 3, 10)).toEqual({ sheets: 1, bytes: 10 });
    expect(styleCost("one adopted stylesheet", 0, 10)).toEqual({ sheets: 0, bytes: 0 });
  });

  it("property: no random page rule ever reaches inside a shadow root", () => {
    const tags = ["div", "span", "button", "h2", "p", "*"];
    const classes = ["a", "b", "c", "page"];
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const pick = <T,>(xs: T[]) => xs[rng.int(0, xs.length - 1)]!;
      const compound = () => `${pick(tags)}${rng.next() < 0.5 ? `.${pick(classes)}` : ""}`;
      const rules = Array.from({ length: 20 }, () => ({ selector: Array.from({ length: rng.int(1, 3) }, compound).join(" "), props: ["color"] }));
      const host: El = { ...el("x-el", [], main), shadowRoot: true };
      let parent: El = host;
      const internals: El[] = [];
      for (let i = 0; i < 8; i++) internals.push((parent = el(pick(tags.slice(0, 5)), [pick(classes)], rng.next() < 0.5 ? parent : host)));
      if (pageRulesReaching(rules, internals).length) throw new Error(`seed ${seed}`);
    }
  });
});

describe("events seen by a document listener", () => {
  it("retargets to the host, hides closed roots from composedPath and stops change at the shadow root", () => {
    const tree = (root: "none" | "open" | "closed") => {
      const host: El = { ...el("x-pick", [], el("body")), shadowRoot: root !== "none", closed: root === "closed" };
      const button = el("button", [], host);
      return { nav: button, day: button, input: el("input", [], host) };
    };
    const session: Interaction[] = [
      { type: "click", on: "nav" },
      { type: "input", on: "input" },
      { type: "input", on: "input" },
      { type: "change", on: "input" },
    ];
    expect(TRACKING.map((t) => track(tree(t.root), session, t))).toEqual([
      { seen: 4, named: 4, commits: 1 },
      { seen: 3, named: 0, commits: 0 },
      { seen: 3, named: 3, commits: 0 },
      { seen: 3, named: 0, commits: 0 },
      { seen: 4, named: 0, commits: 1 },
    ]);
  });

  it("reports the outermost host for event.target and the innermost closed host for composedPath", () => {
    const outer: El = { ...el("x-outer", [], el("body")), shadowRoot: true };
    const inner: El = { ...el("x-inner", [], outer), shadowRoot: true, closed: true };
    const p = el("p", [], inner);
    expect([seenByDocument(p, "click", "target"), seenByDocument(p, "click", "composedPath"), seenByDocument(p, "change", "target")]).toEqual([outer, inner, undefined]);
  });
});
