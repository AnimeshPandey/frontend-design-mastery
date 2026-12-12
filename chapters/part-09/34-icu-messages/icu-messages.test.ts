import { describe, expect, it } from "vitest";
import { PLURAL_PICKERS, escapeHtml, formatMessage, wrongPlurals } from "./icu-messages.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("icu-messages", () => {
  it("formats EN plurals", () => {
    const cat = { n: { one: "{count} item", other: "{count} items" } };
    expect(formatMessage(cat, "n", { count: 1 }, "en").text).toBe("1 item");
    expect(formatMessage(cat, "n", { count: 3 }, "en").text).toBe("3 items");
  });

  it("formats PL few", () => {
    const cat = {
      n: { one: "1", few: "few", many: "many", other: "other" },
    };
    expect(formatMessage(cat, "n", { count: 3 }, "pl").text).toBe("few");
  });

  it("escapes interpolation", () => {
    const cat = { h: "Hi {name}" };
    const r = formatMessage(cat, "h", { name: "<b>" });
    expect(r.text).toContain("&lt;");
    expect(r.escaped).toBeGreaterThan(0);
  });

  it("escapeHtml counts replacements", () => {
    expect(escapeHtml("a&b").escaped).toBe(1);
  });
});

describe("property: interpolated values cannot inject markup", () => {
  const chars = "ab <>&\"'1";
  const unescape = (s: string) => s.replace(/&lt;|&gt;|&quot;|&#39;|&amp;/g, (e) => ({ "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" })[e]!);
  it("escapes every unsafe character, round-trips, and picks the Polish plural category by rule", () => {
    for (let seed = 0; seed < 500; seed++) {
      const rng = mulberry32(seed);
      const raw = Array.from({ length: rng.int(0, 12) }, () => chars[rng.int(0, chars.length - 1)]).join("");
      const e = escapeHtml(raw);
      expect(e.text).not.toMatch(/[<>"']/);
      expect(unescape(e.text)).toBe(raw);
      expect(e.escaped).toBe((raw.match(/[<>&"']/g) ?? []).length);
      const out = formatMessage({ hi: "<b>{name}</b>" }, "hi", { name: raw });
      expect(out.text).toBe(`<b>${e.text}</b>`);
      const n = rng.int(0, 1_000);
      const pl = formatMessage({ files: { one: "one", few: "few", many: "many", other: "other" } }, "files", { count: n }, "pl").text;
      const few = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
      expect(pl).toBe(n === 1 ? "one" : few ? "few" : "many");
    }
  });
});

describe("wrongPlurals", () => {
  it("counts plural categories that disagree with CLDR for en, fr, pl, ru and ar", () => {
    expect(PLURAL_PICKERS.map((p) => wrongPlurals(p.pick, 25))).toEqual([
      [0, 1, 25, 25, 25],
      [0, 1, 3, 4, 25],
      [0, 1, 0, 25, 25],
      [0, 0, 0, 0, 0],
    ]);
  });
});
