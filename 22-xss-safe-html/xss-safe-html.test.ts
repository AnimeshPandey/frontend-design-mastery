import { describe, expect, it } from "vitest";
import { createDomModel } from "./xss-safe-html.js";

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
