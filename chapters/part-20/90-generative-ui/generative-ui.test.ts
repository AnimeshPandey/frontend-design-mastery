import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { type Node, RETRIES, agentReply, executable, renderCatalog, renderInnerHtml, renderSpread, retryRun, validate } from "./generative-ui.js";

describe("generative UI", () => {
  it("validates components and props against the catalog", () => {
    expect(validate({ type: "Carousel", props: {} }).errors).toEqual(["unknown component Carousel"]);
    expect(validate({ type: "Metric", props: { label: "x", value: "3 days" } }).errors).toEqual(["Metric.value is not a valid number"]);
    expect(validate({ type: "Image", props: { src: "https://a.example/x.png" } }).errors).toEqual(["Image.alt is required"]);
    for (const href of ["javascript:alert(1)", "data:text/html,<b>", "http://a.example", " https://a.example"]) expect(validate({ type: "Link", props: { label: "x", href } }).errors).toHaveLength(1);
    expect(validate({ type: "Button", props: { label: "Go", action: "approve", onclick: "x()" } })).toEqual({ errors: [], stripped: ["onclick"] });
    expect(validate({ type: "Text", props: { text: "x" }, children: [] }).errors).toEqual(["Text cannot have children"]);
  });

  it("escapes text, strips unknown props and cuts trees past the limits", () => {
    const r = renderCatalog({ type: "Button", props: { label: "<b>Go</b>", action: "approve", onclick: "x()" } }, "fallback per node");
    expect(r.html).toBe('<button type="button" data-action="approve">&#60;b&#62;Go&#60;/b&#62;</button>');
    let deep: Node = { type: "Text", props: { text: "leaf" } };
    for (let i = 0; i < 8; i++) deep = { type: "Stack", props: {}, children: [deep] };
    expect(renderCatalog(deep, "fallback per node").issues).toContain("tree too large");
    expect(renderCatalog(deep, "reject message").lost).toBe(true);
  });

  it("property: per-node fallback never runs attacker code or loses a reply, and clean replies render the same everywhere", () => {
    for (let seed = 0; seed < 30; seed++) {
      const rng = mulberry32(seed);
      for (let i = 0; i < 50; i++) {
        const { tree, faults } = agentReply(rng);
        const r = renderCatalog(tree, "fallback per node");
        expect(executable(r.html)).toBe(false);
        expect(r.lost).toBe(false);
        if (!faults.length) {
          expect(r.issues).toEqual([]);
          expect(renderSpread(tree)).toBe(r.html);
          expect(renderInnerHtml(tree)).toBe(r.html);
        }
        if (faults.includes("javascript: link") || faults.includes("markup in text")) expect(executable(renderInnerHtml(tree))).toBe(true);
      }
    }
  });
});

describe("retryRun", () => {
  it("trades model calls and waiting against fallbacks, and never fixes an injected link", () => {
    const errors = [[], ["wrong prop type"], ["javascript: link"], ["unknown component", "missing alt text"]];
    const alternating = () => {
      let i = 0;
      return { next: () => (i++ % 2 ? 0.1 : 0.9), int: () => 0 };
    };
    expect(RETRIES.map((r) => retryRun(errors, r, alternating()))).toEqual([
      { calls: 4, lost: 3, fallback: 0, waited: 0, worstS: 2, redrawn: 0 },
      { calls: 4, lost: 0, fallback: 4, waited: 0, worstS: 2, redrawn: 0 },
      { calls: 7, lost: 3, fallback: 0, waited: 3, worstS: 4, redrawn: 0 },
      { calls: 7, lost: 0, fallback: 3, waited: 3, worstS: 4, redrawn: 0 },
      { calls: 12, lost: 0, fallback: 1, waited: 3, worstS: 8, redrawn: 0 },
      { calls: 12, lost: 0, fallback: 1, waited: 0, worstS: 2, redrawn: 2 },
    ]);
  });
});
