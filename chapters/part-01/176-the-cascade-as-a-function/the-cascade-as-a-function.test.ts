import { describe, expect, it } from "vitest";
import { randomSheet } from "./random-sheet.js";
import { compare, lostAt, specificityOf, winner, type Sheet, type Specificity } from "./the-cascade-as-a-function.js";

const named = (sheet: Sheet) => winner(sheet)?.name;

describe("the cascade as a function", () => {
  it("lets a later layer beat a more specific selector in an earlier one", () => {
    const sheet: Sheet = {
      layers: ["base", "theme"],
      declarations: [
        { name: "base id", layer: "base", specificity: [1, 0, 0] },
        { name: "theme element", layer: "theme", specificity: [0, 0, 1] },
      ],
    };
    expect(named(sheet)).toBe("theme element");
    expect(lostAt(sheet, "base id")).toBe("layer");
  });

  it("turns the layer order around for !important, unlayered styles included", () => {
    const sheet: Sheet = {
      layers: ["base", "theme"],
      declarations: [
        { name: "unlayered", important: true },
        { name: "theme", layer: "theme", important: true },
        { name: "base", layer: "base", important: true },
      ],
    };
    expect(named(sheet)).toBe("base");
  });

  it("counts a layer's own styles as later than its sublayers", () => {
    const sheet: Sheet = {
      layers: ["ui", "ui.button"],
      declarations: [{ name: "ui" , layer: "ui" }, { name: "sublayer", layer: "ui.button", specificity: [1, 0, 0] }],
    };
    expect(named(sheet)).toBe("ui");
  });

  it("puts the style attribute above selectors, and !important above the style attribute", () => {
    const inline = { name: "inline", inline: true };
    const id = { name: "id", specificity: [1, 0, 0] as Specificity };
    expect(named({ declarations: [inline, id] })).toBe("inline");
    expect(named({ declarations: [inline, { ...id, important: true }] })).toBe("id");
  });

  it("puts an animation above normal declarations and below important ones", () => {
    const animation = { name: "animation", animation: true };
    expect(named({ declarations: [{ name: "inline", inline: true }, animation] })).toBe("animation");
    expect(named({ declarations: [animation, { name: "forced", important: true }] })).toBe("forced");
  });

  it("uses scope proximity only when specificity is equal, and before order", () => {
    const near = { name: "near", hops: 1, specificity: [0, 1, 0] as Specificity };
    const far = { name: "far", hops: 3, specificity: [0, 1, 0] as Specificity };
    const unscoped = { name: "unscoped", specificity: [0, 1, 0] as Specificity };
    expect(named({ declarations: [near, far, unscoped] })).toBe("near");
    expect(named({ declarations: [near, { ...far, specificity: [0, 2, 0] }] })).toBe("far");
    expect(lostAt({ declarations: [near, far] }, "far")).toBe("scope proximity");
  });

  it("counts specificity as the Selectors specification's examples do", () => {
    const cases: [string, Specificity][] = [
      ["*", [0, 0, 0]],
      ["li", [0, 0, 1]],
      ["ul li", [0, 0, 2]],
      ["ul ol+li", [0, 0, 3]],
      ["h1 + *[rel=up]", [0, 1, 1]],
      ["ul ol li.red", [0, 1, 3]],
      ["li.red.level", [0, 2, 1]],
      ["#x34y", [1, 0, 0]],
      ["#s12:not(FOO)", [1, 0, 1]],
      [".foo :is(.bar, #baz)", [1, 1, 0]],
      [".qux:where(em, #foo#bar#baz)", [0, 1, 0]],
      ["p::first-line", [0, 0, 2]],
      ["li:nth-child(2n + 1 of .a, #b)", [1, 1, 1]],
      [".\\32 xl\\:text-white", [0, 1, 0]],
      [".\u00fcber", [0, 1, 0]],
      [":host(.a)", [0, 2, 0]],
    ];
    for (const [selector, expected] of cases) expect(specificityOf(selector), selector).toEqual(expected);
  });

  it("property: the winner beats every other declaration, and removing a loser changes nothing", () => {
    for (let seed = 1; seed <= 500; seed++) {
      const { sheet } = randomSheet(seed);
      const top = winner(sheet)!;
      const at = sheet.declarations.indexOf(top);
      sheet.declarations.forEach((other, i) => {
        if (other === top) return;
        expect(compare(top, other, sheet.layers ?? [], at > i)[0], `seed ${seed}`).toBeGreaterThan(0);
        expect(winner({ ...sheet, declarations: sheet.declarations.filter((d) => d !== other) }), `seed ${seed}`).toBe(top);
      });
    }
  });
});
