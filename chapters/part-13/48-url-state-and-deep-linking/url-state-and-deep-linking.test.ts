import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  createHistory,
  DEFAULTS,
  fromSearch,
  randomFilters,
  sameFilters,
  shareLinks,
  toSearch,
  typeQuery,
} from "./url-state-and-deep-linking.js";

describe("serialization", () => {
  it("omits defaults, so the default view has a clean URL", () => {
    expect(toSearch(DEFAULTS)).toBe("");
  });

  it("parses hostile input into valid filters", () => {
    const f = fromSearch("category=../../etc&min=abc&max=-1&rating=99&brand=nope&stock=yes");
    expect(f).toEqual({ ...DEFAULTS, maxPrice: 0, minRating: 5 });
  });

  it("property: every filter state survives a round trip through the URL", () => {
    const rng = mulberry32(11);
    for (let i = 0; i < 2_000; i++) {
      const f = randomFilters(rng);
      if (!sameFilters(fromSearch(toSearch(f)), f)) throw new Error(`lost state: ${toSearch(f)}`);
    }
  });

  it("property: parsing random junk never throws and is idempotent", () => {
    const rng = mulberry32(12);
    const keys = ["q", "category", "brand", "min", "max", "rating", "stock", "sort", "x"];
    const values = ["", "1", "-3", "1e400", "NaN", "audio", "acme", "rating", "%E0%A4%A", "<b>"];
    for (let i = 0; i < 2_000; i++) {
      const search = Array.from({ length: rng.int(0, 6) }, () => `${keys[rng.int(0, 8)]}=${values[rng.int(0, 9)]}`).join("&");
      const once = fromSearch(search);
      expect(sameFilters(fromSearch(toSearch(once)), once)).toBe(true);
    }
  });
});

describe("sharing and history", () => {
  it("URL state reproduces every non-default shared link; memory reproduces none", () => {
    const url = shareLinks(mulberry32(3), 200, "url");
    const memory = shareLinks(mulberry32(3), 200, "memory");
    expect(url.reproduced).toBe(200);
    expect(memory.reproduced).toBe(200 - memory.nonDefault);
  });

  it("push per keystroke traps Back; replace leaves one entry", () => {
    expect(typeQuery("mouse", "push")).toEqual({ keystrokes: 5, entries: 5, backsToLeave: 5 });
    expect(typeQuery("mouse", "replace-then-push")).toEqual({ keystrokes: 5, entries: 1, backsToLeave: 1 });
  });

  it("pushing after Back drops the forward entries", () => {
    const h = createHistory("/a");
    h.push("/b");
    h.push("/c");
    h.back();
    h.push("/d");
    expect([h.current(), h.length()]).toEqual(["/d", 3]);
  });
});
