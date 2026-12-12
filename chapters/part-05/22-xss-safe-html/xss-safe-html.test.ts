import { describe, expect, it } from "vitest";
import { ESCAPERS, breakouts, createDomModel, encodeFor } from "./xss-safe-html.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("xss-safe-html", () => {
  it("text renderer never calls the HTML sink", () => {
    const dom = createDomModel();
    dom.renderText(`<script>alert(1)</script>`);
    expect(dom.sinks.innerHTMLCalls).toBe(0);
    expect(dom.sinks.textContentCalls).toBe(1);
    expect(dom.sinks.executedScripts).toBe(0);
  });

  it("unsafe HTML path increments sink executions", () => {
    const dom = createDomModel();
    dom.renderUnsafeHtml(`<script>x()</script><a href="javascript:x()">`);
    expect(dom.sinks.innerHTMLCalls).toBe(1);
    expect(dom.sinks.executedScripts).toBeGreaterThan(0);
  });
});

describe("property: the text sink never executes", () => {
  const parts = ["hello", "<b>", "</b>", "<script>alert(1)</script>", " onerror=", "javascript:", "<img src=x", ">", "&lt;", "\"", "'"];
  it("renderText keeps any string as text with 0 executions; each extra script element adds exactly 1 on the unsafe path", () => {
    for (let seed = 0; seed < 500; seed++) {
      const rng = mulberry32(seed);
      const value = Array.from({ length: rng.int(0, 8) }, () => parts[rng.int(0, parts.length - 1)]).join("");
      const safe = createDomModel();
      safe.renderText(value);
      expect(safe.text).toBe(value);
      expect(safe.sinks).toEqual({ innerHTMLCalls: 0, textContentCalls: 1, executedScripts: 0 });
      const a = createDomModel();
      a.renderUnsafeHtml(value);
      const b = createDomModel();
      b.renderUnsafeHtml(`${value}<script>x()</script>`);
      expect(b.sinks.executedScripts).toBe(a.sinks.executedScripts + 1);
    }
  });
});

describe("breakouts", () => {
  it("counts payloads that escape each context, per escaping approach", () => {
    expect(ESCAPERS.map((e) => breakouts(e.esc))).toEqual([
      [2, 2, 5, 3, 3],
      [0, 2, 4, 3, 2],
      [0, 0, 4, 1, 0],
      [0, 0, 0, 0, 0],
    ]);
  });

  it("encodes for the context it is used in", () => {
    expect(encodeFor('a"b', "script")).toBe('a\\"b');
    expect(encodeFor("javascript:alert(1)", "href")).toBe("about:blank");
    expect(encodeFor("a b", "unquoted")).toBe("a&#x20;b");
  });
});
