import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

describe("Challenge 1: merge untrusted JSON without polluting prototypes", () => {
  it("deep-merges plain objects and replaces everything else", async () => {
    // @ts-expect-error challenge
    const { safeMerge } = await import("./dom-xss-gadgets-and-sanitizers.js");
    const when = new Date(0);
    const target = { a: { b: 1, c: [1] }, d: 1 };
    const source = { a: { c: [2], e: { f: 2 } }, g: when, d: null };
    const copy = JSON.parse(JSON.stringify({ target, source }));
    const out = safeMerge(target, source);
    expect(out).toEqual({ a: { b: 1, c: [2], e: { f: 2 } }, d: null, g: when });
    expect(out.g).toBe(when);
    expect(JSON.parse(JSON.stringify({ target, source }))).toEqual(copy);
    expect(out.a).not.toBe(target.a);
  });

  it("drops __proto__, constructor and prototype keys at any depth", async () => {
    // @ts-expect-error challenge
    const { safeMerge } = await import("./dom-xss-gadgets-and-sanitizers.js");
    const evil = JSON.parse('{"__proto__":{"polluted":"yes"},"a":{"constructor":{"prototype":{"polluted":"yes"}},"prototype":1,"ok":2}}');
    const out = safeMerge({ a: { keep: 1 } }, evil);
    expect(out).toEqual({ a: { keep: 1, ok: 2 } });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.hasOwn(out, "__proto__")).toBe(false);
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
  });

  it("property: random merges never add a property to Object.prototype", async () => {
    // @ts-expect-error challenge
    const { safeMerge } = await import("./dom-xss-gadgets-and-sanitizers.js");
    const rng = mulberry32(129);
    const keys = ["a", "b", "__proto__", "constructor", "prototype", "x"];
    const build = (depth: number): string => (depth === 0 || rng.next() < 0.3 ? String(rng.int(0, 9)) : `{${Array.from({ length: rng.int(1, 3) }, () => `"${keys[rng.int(0, keys.length - 1)]}":${build(depth - 1)}`).join(",")}}`);
    const before = Object.getOwnPropertyNames(Object.prototype).length;
    for (let i = 0; i < 300; i++) safeMerge(JSON.parse(build(3)), JSON.parse(build(4)));
    expect(Object.getOwnPropertyNames(Object.prototype).length).toBe(before);
  });
});

const tt = (sourceFile: string, line: number, sample: string, directive = "require-trusted-types-for") => ({ directive, sourceFile, line, sample });

describe("Challenge 2: group Trusted Types violation reports for a rollout", () => {
  it("groups sink violations by sink and location and policy violations by name", async () => {
    // @ts-expect-error challenge
    const { groupViolations } = await import("./dom-xss-gadgets-and-sanitizers.js");
    const reports = [
      tt("https://app.example/main.js", 10, "Element innerHTML|<b>hi</b>"),
      tt("https://app.example/main.js", 10, "Element innerHTML|<img src=x>"),
      tt("https://app.example/main.js", 10, "Element innerHTML|<b>hi</b>"),
      tt("https://app.example/vendor.js", 3, "HTMLScriptElement src|https://cdn.example/a.js"),
      tt("chrome-extension://abc/content.js", 1, "Element innerHTML|ad"),
      tt("https://app.example/main.js", 2, "dompurify", "trusted-types"),
      tt("https://app.example/main.js", 9, "dompurify", "trusted-types"),
      tt("https://app.example/x.js", 1, "legacy", "trusted-types"),
      tt("https://app.example/x.js", 1, "x", "script-src"),
    ];
    expect(groupViolations(reports, ["chrome-extension://", "moz-extension://"])).toEqual({
      sinks: [
        { sink: "Element innerHTML", location: "https://app.example/main.js:10", count: 3, samples: ["<b>hi</b>", "<img src=x>"] },
        { sink: "HTMLScriptElement src", location: "https://app.example/vendor.js:3", count: 1, samples: ["https://cdn.example/a.js"] },
      ],
      policies: [{ name: "dompurify", count: 2 }, { name: "legacy", count: 1 }],
    });
  });

  it("keeps at most three samples, keeps pipes inside values and breaks ties by location then sink", async () => {
    // @ts-expect-error challenge
    const { groupViolations } = await import("./dom-xss-gadgets-and-sanitizers.js");
    const reports = ["a", "b", "c", "d", "a|b"].map((v) => tt("https://app.example/b.js", 1, `eval|${v}`));
    reports.push(tt("https://app.example/a.js", 5, "Function|x"), tt("https://app.example/a.js", 5, "Element outerHTML|y"));
    const out = groupViolations(reports, []);
    expect(out.sinks[0]).toEqual({ sink: "eval", location: "https://app.example/b.js:1", count: 5, samples: ["a", "b", "c"] });
    expect(out.sinks.slice(1).map((s: { sink: string }) => s.sink)).toEqual(["Element outerHTML", "Function"]);
    expect(groupViolations([tt("f.js", 1, "eval|a|b")], []).sinks[0].samples).toEqual(["a|b"]);
    expect(groupViolations([], [])).toEqual({ sinks: [], policies: [] });
  });
});
