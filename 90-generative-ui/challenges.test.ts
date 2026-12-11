import { describe, expect, it } from "vitest";

const schema = {
  type: "object",
  required: ["title", "items"],
  additionalProperties: false,
  properties: {
    title: { type: "string", minLength: 1, maxLength: 20 },
    tone: { enum: ["info", "warning"] },
    count: { type: "integer", minimum: 0, exclusiveMaximum: 100 },
    href: { type: "string", pattern: "^https://" },
    items: {
      type: "array",
      maxItems: 3,
      items: { type: "object", required: ["sku"], properties: { sku: { type: "string" }, price: { type: ["number", "null"], minimum: 0 } } },
    },
    meta: { type: "object", additionalProperties: { type: "string" } },
  },
};

describe("Challenge 1 — validate props against a JSON Schema subset", () => {
  it("accepts a valid value", async () => {
    // @ts-expect-error challenge
    const { validateSchema } = await import("./generative-ui.js");
    expect(validateSchema(schema, { title: "Café 🚚", tone: "info", count: 99, href: "https://a.example", items: [{ sku: "A", price: null }, { sku: "B", price: 0 }], meta: { a: "b" } })).toEqual([]);
  });

  it("reports every violation with a JSON Pointer path and the keyword that failed", async () => {
    // @ts-expect-error challenge
    const { validateSchema } = await import("./generative-ui.js");
    const errors = validateSchema(schema, { title: "", tone: "loud", count: 100, href: "javascript:x", items: [{ price: -1 }, { sku: 3 }, { sku: "c" }, { sku: "d" }], meta: { a: 1 }, onclick: "x()" });
    expect(errors).toEqual([
      { path: "/title", keyword: "minLength" },
      { path: "/tone", keyword: "enum" },
      { path: "/count", keyword: "exclusiveMaximum" },
      { path: "/href", keyword: "pattern" },
      { path: "/items", keyword: "maxItems" },
      { path: "/items/0", keyword: "required" },
      { path: "/items/0/price", keyword: "minimum" },
      { path: "/items/1/sku", keyword: "type" },
      { path: "/meta/a", keyword: "type" },
      { path: "/onclick", keyword: "additionalProperties" },
    ]);
    expect(validateSchema(schema, [])).toEqual([{ path: "", keyword: "type" }]);
    expect(validateSchema({ type: "integer" }, 1.5)).toEqual([{ path: "", keyword: "type" }]);
    expect(validateSchema({ type: "string", maxLength: 2 }, "🚚🚚")).toEqual([]);
    expect(validateSchema({ properties: { "a/b": { type: "string" } } }, { "a/b": 1 })).toEqual([{ path: "/a~1b", keyword: "type" }]);
    expect(validateSchema({ const: 3 }, 4)).toEqual([{ path: "", keyword: "const" }]);
  });
});

describe("Challenge 2 — assemble a component tree streamed as a flat list", () => {
  it("renders what has arrived, with placeholders for children still to come", async () => {
    // @ts-expect-error challenge
    const { assemble } = await import("./generative-ui.js");
    const root = { id: "root", type: "Card", props: { title: "Order" }, children: ["t", "s"] };
    expect(assemble("root", [root])).toEqual({
      tree: { type: "Card", props: { title: "Order" }, children: [{ type: "Placeholder", props: { id: "t" } }, { type: "Placeholder", props: { id: "s" } }] },
      pending: ["t", "s"],
    });
    const later = [
      { id: "m", type: "Metric", props: { label: "Late", value: 3 } },
      root,
      { id: "s", type: "Stack", props: {}, children: ["m", "x"] },
      { id: "t", type: "Text", props: { text: "draft" } },
      { id: "t", type: "Text", props: { text: "final" } },
      { id: "orphan", type: "Text", props: { text: "never referenced" } },
    ];
    expect(assemble("root", later)).toEqual({
      tree: {
        type: "Card",
        props: { title: "Order" },
        children: [{ type: "Text", props: { text: "final" } }, { type: "Stack", props: {}, children: [{ type: "Metric", props: { label: "Late", value: 3 } }, { type: "Placeholder", props: { id: "x" } }] }],
      },
      pending: ["x"],
    });
    expect(assemble("root", [])).toEqual({ tree: { type: "Placeholder", props: { id: "root" } }, pending: ["root"] });
  });

  it("rejects cycles and a component placed twice", async () => {
    // @ts-expect-error challenge
    const { assemble } = await import("./generative-ui.js");
    expect(() => assemble("a", [{ id: "a", type: "Stack", props: {}, children: ["b"] }, { id: "b", type: "Stack", props: {}, children: ["a"] }])).toThrow(/cycle/);
    expect(() => assemble("a", [{ id: "a", type: "Stack", props: {}, children: ["b", "b"] }, { id: "b", type: "Text", props: { text: "x" } }])).toThrow(/twice/);
  });
});
