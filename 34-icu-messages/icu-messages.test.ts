import { describe, expect, it } from "vitest";
import { escapeHtml, formatMessage } from "./icu-messages.js";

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
