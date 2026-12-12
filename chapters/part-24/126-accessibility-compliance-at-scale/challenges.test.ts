import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

describe("Challenge 1: check text contrast against WCAG 2.2", () => {
  it("computes the contrast ratio from relative luminance", async () => {
    // @ts-expect-error challenge
    const { checkContrast } = await import("./accessibility-compliance-at-scale.js");
    expect(checkContrast("#000", "#ffffff").ratio).toBeCloseTo(21, 5);
    expect(checkContrast("#abcdef", "#ABCDEF").ratio).toBeCloseTo(1, 5);
    expect(checkContrast("#767676", "#fff").ratio).toBeCloseTo(4.54, 2);
    expect(checkContrast("#777777", "#fff").ratio).toBeCloseTo(4.48, 2);
  });

  it("applies the thresholds for normal and large text", async () => {
    // @ts-expect-error challenge
    const { checkContrast } = await import("./accessibility-compliance-at-scale.js");
    expect(checkContrast("#767676", "#fff")).toMatchObject({ large: false, aa: true, aaa: false });
    expect(checkContrast("#777777", "#fff")).toMatchObject({ large: false, aa: false, aaa: false });
    expect(checkContrast("#777777", "#fff", { pt: 18, bold: false })).toMatchObject({ large: true, aa: true });
    expect(checkContrast("#777777", "#fff", { pt: 14, bold: true })).toMatchObject({ large: true, aa: true });
    expect(checkContrast("#777777", "#fff", { pt: 14, bold: false })).toMatchObject({ large: false, aa: false });
    expect(checkContrast("#959595", "#fff", { pt: 24, bold: false }).aa).toBe(false);
    expect(checkContrast("#949494", "#fff", { pt: 24, bold: false }).aa).toBe(true);
    expect(checkContrast("#000", "#fff")).toMatchObject({ aa: true, aaa: true });
    expect(() => checkContrast("#12", "#fff")).toThrow();
    expect(() => checkContrast("red", "#fff")).toThrow();
  });

  it("property: the ratio is symmetric and between 1 and 21", async () => {
    // @ts-expect-error challenge
    const { checkContrast } = await import("./accessibility-compliance-at-scale.js");
    const rng = mulberry32(126);
    const hex = () => "#" + Array.from({ length: 3 }, () => rng.int(0, 255).toString(16).padStart(2, "0")).join("");
    for (let round = 0; round < 200; round++) {
      const a = hex();
      const b = hex();
      const r = checkContrast(a, b).ratio;
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(21 + 1e-9);
      expect(checkContrast(b, a).ratio).toBeCloseTo(r, 10);
    }
  });
});

describe("Challenge 2: compute the order the Tab key visits elements", () => {
  it("puts positive tabindex first, then the rest in document order", async () => {
    // @ts-expect-error challenge
    const { tabOrder } = await import("./accessibility-compliance-at-scale.js");
    const page = [
      { id: "skip", tag: "a", href: "#main" },
      { id: "logo", tag: "img" },
      { id: "search", tag: "input", tabindex: 2 },
      { id: "menu", tag: "div", tabindex: 0 },
      { id: "promo", tag: "button", tabindex: 1 },
      { id: "help", tag: "a" },
      { id: "card", tag: "div", tabindex: -1 },
      { id: "save", tag: "button" },
      { id: "late", tag: "textarea", tabindex: 1 },
      { id: "csrf", tag: "input", type: "hidden" },
      { id: "notes", tag: "div", contenteditable: true },
    ];
    expect(tabOrder(page)).toEqual(["promo", "late", "search", "skip", "menu", "save", "notes"]);
  });

  it("skips disabled controls and anything inside hidden or inert containers", async () => {
    // @ts-expect-error challenge
    const { tabOrder } = await import("./accessibility-compliance-at-scale.js");
    const page = [
      { id: "dialog", tag: "div", inert: true },
      { id: "close", tag: "button", parent: "dialog" },
      { id: "panel", tag: "section", hidden: true },
      { id: "wrap", tag: "div", parent: "panel" },
      { id: "deep", tag: "a", href: "/x", parent: "wrap" },
      { id: "off", tag: "button", disabled: true },
      { id: "offTab", tag: "select", disabled: true, tabindex: 0 },
      { id: "ok", tag: "select" },
      { id: "divOff", tag: "div", disabled: true, tabindex: 0 },
    ];
    expect(tabOrder(page)).toEqual(["ok", "divOff"]);
  });

  it("property: every visited element appears once, and removing tabindex values keeps document order", async () => {
    // @ts-expect-error challenge
    const { tabOrder } = await import("./accessibility-compliance-at-scale.js");
    const rng = mulberry32(1260);
    const tags = ["a", "button", "div", "input", "span"];
    for (let round = 0; round < 100; round++) {
      const page = Array.from({ length: rng.int(0, 12) }, (_, i) => ({ id: `e${i}`, tag: tags[rng.int(0, tags.length - 1)]!, href: rng.next() < 0.5 ? "/" : undefined, tabindex: rng.next() < 0.4 ? rng.int(-1, 3) : undefined }));
      const order = tabOrder(page) as string[];
      expect(new Set(order).size).toBe(order.length);
      const plain = tabOrder(page.map(({ tabindex, ...rest }) => ({ ...rest, tabindex: tabindex === undefined ? undefined : Math.min(tabindex, 0) }))) as string[];
      expect(plain).toEqual([...plain].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))));
    }
  });
});
