import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  composingSearch,
  isSubmitEnter,
  keepCaret,
  lengths,
  matchKey,
  truncateGraphemes,
} from "./typing-in-any-language.js";

describe("isSubmitEnter", () => {
  it("sends on a plain Enter", () => {
    expect(isSubmitEnter({ key: "Enter", keyCode: 13, isComposing: false })).toBe(true);
  });

  it("does not send while composing, in either event order", () => {
    expect(isSubmitEnter({ key: "Enter", keyCode: 229, isComposing: true })).toBe(false);
    expect(isSubmitEnter({ key: "Enter", keyCode: 229, isComposing: false })).toBe(false);
  });

  it("leaves Shift and Enter for a new line, and ignores other keys", () => {
    expect(isSubmitEnter({ key: "Enter", shiftKey: true })).toBe(false);
    expect(isSubmitEnter({ key: "a" })).toBe(false);
  });
});

describe("composingSearch", () => {
  const record = () => {
    const sent: string[] = [];
    return { sent, field: composingSearch((query) => sent.push(query)) };
  };

  it("searches once when the last input comes before compositionend", () => {
    const { sent, field } = record();
    field.compositionstart();
    field.input("t");
    field.input("と");
    field.input("東京");
    field.compositionend("東京");
    expect(sent).toEqual(["東京"]);
  });

  it("searches once when the last input comes after compositionend", () => {
    const { sent, field } = record();
    field.compositionstart();
    field.input("と");
    field.compositionend("東京");
    field.input("東京");
    expect(sent).toEqual(["東京"]);
  });

  it("searches the same word again after the app resets the field", () => {
    const { sent, field } = record();
    field.input("oslo");
    field.reset();
    field.input("oslo");
    expect(sent).toEqual(["oslo", "oslo"]);
  });

  it("searches every change typed without composition", () => {
    const { sent, field } = record();
    for (const value of ["o", "os", "osl", "os"]) field.input(value);
    expect(sent).toEqual(["o", "os", "osl", "os"]);
  });
});

describe("lengths and truncateGraphemes", () => {
  it("counts one family four ways", () => {
    expect(lengths("👨‍👩‍👧")).toEqual({ units: 8, points: 5, graphemes: 1, bytes: 18 });
  });

  it("counts a decomposed accent as one character", () => {
    expect(lengths("e\u0301")).toEqual({ units: 2, points: 2, graphemes: 1, bytes: 3 });
  });

  it("property: a truncated text is a prefix with no broken character", () => {
    const random = mulberry32(189);
    const pieces = ["a", "é", "e\u0301", "👨‍👩‍👧", "🇮🇳", "की", " ", "東"];
    for (let run = 0; run < 200; run++) {
      const text = Array.from({ length: random.int(0, 7) }, () => pieces[random.int(0, pieces.length - 1)]).join("");
      const max = random.int(0, 7);
      const cut = truncateGraphemes(text, max);
      expect(text.startsWith(cut)).toBe(true);
      expect(lengths(cut).graphemes).toBe(Math.min(max, lengths(text).graphemes));
      // In Unicode mode this matches a surrogate only when it has no partner.
      expect(cut).not.toMatch(/\p{Surrogate}/u);
    }
  });
});

describe("keepCaret", () => {
  const fours = (digits: string) => digits.replace(/(.{4})(?=.)/g, "$1 ");

  it("moves the caret past the space that formatting adds", () => {
    expect(keepCaret("12349 5678", 5, fours)).toEqual({ value: "1234 9567 8", caret: 6 });
  });

  it("keeps the caret at the start and at the end", () => {
    expect(keepCaret("12345678", 0, fours)).toEqual({ value: "1234 5678", caret: 0 });
    expect(keepCaret("12345678", 8, fours)).toEqual({ value: "1234 5678", caret: 9 });
  });

  it("reads the digits of other scripts", () => {
    expect(keepCaret("\uff11\uff12\uff13\uff14\uff15", 5, fours)).toEqual({ value: "1234 5", caret: 6 });
    expect(keepCaret("\u0661\u0662\u0663", 1, fours)).toEqual({ value: "123", caret: 1 });
    expect(keepCaret("\u0967\u0968\u0969", 3, fours)).toEqual({ value: "123", caret: 3 });
  });

  it("property: the digits before the caret never change", () => {
    const random = mulberry32(7);
    for (let run = 0; run < 300; run++) {
      const typed = Array.from({ length: random.int(0, 13) }, () => "0123456789 -"[random.int(0, 11)]).join("");
      const caret = random.int(0, typed.length);
      const out = keepCaret(typed, caret, fours);
      const digits = (text: string) => text.replace(/\D/g, "");
      expect(digits(out.value.slice(0, out.caret)), `${typed} @ ${caret}`).toBe(digits(typed.slice(0, caret)));
    }
  });
});

describe("matchKey", () => {
  it("matches composed and decomposed text, with or without Latin accents", () => {
    expect(matchKey("Cre\u0300me")).toBe(matchKey("crème"));
    expect(matchKey("CRÈME")).toBe("creme");
    expect(matchKey("İstanbul")).toBe("istanbul");
  });

  it("keeps the marks that make a different word", () => {
    expect(matchKey("がっこう")).not.toBe(matchKey("かっこう"));
    expect(matchKey("दिन")).not.toBe(matchKey("दान"));
  });

  it("treats the two Greek sigmas as one letter", () => {
    expect(matchKey("\u039f\u0394\u039f\u03a3")).toBe(matchKey("\u03bf\u03b4\u03bf\u03c3"));
  });

  it("leaves letters that do not decompose", () => {
    expect(matchKey("Øst")).toBe("øst");
  });
});
