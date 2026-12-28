import { describe, expect, it } from "vitest";
import {
  ISO_4217,
  allocate,
  applyRate,
  digitsFor,
  formatMoney,
  parseTyped,
  toDecimalString,
  toMinorUnits,
} from "./money-in-the-browser.js";

describe("minor units", () => {
  it("converts text without rounding", () => {
    expect(toMinorUnits("19.99", 2)).toBe(1999n);
    expect(toMinorUnits("-0.05", 2)).toBe(-5n);
    expect(toMinorUnits("9007199254740993.01", 2)).toBe(900719925474099301n);
    expect(() => toMinorUnits("1.005", 2)).toThrow(RangeError);
    expect(() => toMinorUnits("1,5", 2)).toThrow(SyntaxError);
  });

  it("property: every value near zero and far from it round trips", () => {
    for (const digits of [0, 2, 3]) {
      for (const base of [0n, 10n ** 18n]) {
        for (let step = -1100n; step <= 1100n; step++) {
          const minor = base + step;
          expect(toMinorUnits(toDecimalString(minor, digits), digits)).toBe(minor);
        }
      }
    }
  });

  it("refuses a currency that is not in the table", () => {
    expect(digitsFor("KWD", ISO_4217)).toBe(3);
    expect(() => digitsFor("XXX", ISO_4217)).toThrow(RangeError);
    expect(() => digitsFor("toString", ISO_4217)).toThrow(RangeError);
  });
});

describe("formatting and reading", () => {
  it("formats large amounts exactly and with the table's digits", () => {
    expect(formatMoney(1234567890123456789012n, "USD", "en-US", 2)).toBe("$12,345,678,901,234,567,890.12");
    expect(formatMoney(150000n, "HUF", "en-US", 2)).toMatch(/1,500\.00$/);
  });

  it("reads back what it prints, in several locales", () => {
    for (const locale of ["en-US", "de-DE", "de-CH", "fr-FR", "en-IN", "es-ES", "pl-PL", "ar-EG", "fa-IR"]) {
      for (const minor of [0n, 5n, 123456n, 123456789n, -123456789n]) {
        const format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const printed = format.format(toDecimalString(minor, 2) as `${number}`);
        expect(parseTyped(printed, locale, 2), `${locale} ${printed}`).toBe(minor);
      }
    }
  });

  it("accepts the characters a keyboard types", () => {
    expect(parseTyped("1 234,50", "fr-FR", 2)).toBe(123450n);
    expect(parseTyped("1'234.50", "de-CH", 2)).toBe(123450n);
    expect(parseTyped("1.234", "es-ES", 2)).toBe(123400n);
  });

  it("returns undefined instead of guessing", () => {
    expect(parseTyped("1.50", "de-DE", 2)).toBeUndefined();
    expect(parseTyped("1,50", "en-US", 2)).toBeUndefined();
    expect(parseTyped("1.500", "en-US", 2)).toBeUndefined();
    expect(parseTyped("12,34", "en-IN", 2)).toBeUndefined();
    for (const typed of ["", "abc", "1.2.3", "--1", "1e3", "$5"]) expect(parseTyped(typed, "en-US", 2)).toBeUndefined();
  });
});

describe("splitting and rates", () => {
  it("property: a split never loses or invents a unit", () => {
    const weights = [[1n, 1n, 1n], [1n, 2n, 3n, 4n], [0n, 7n, 3n], [999n, 1n]];
    for (const w of weights) {
      const sum = w.reduce((a, b) => a + b, 0n);
      for (let total = -250n; total <= 250n; total++) {
        const shares = allocate(total, w);
        expect(shares.reduce((a, b) => a + b, 0n)).toBe(total);
        shares.forEach((share, i) => {
          const error = share * sum - total * w[i]!;
          expect(error < sum && error > -sum).toBe(true);
          if (w[i] === 0n) expect(share).toBe(0n);
        });
      }
    }
    expect(() => allocate(1n, [0n])).toThrow(RangeError);
    expect(() => allocate(1n, [-1n, 2n])).toThrow(RangeError);
  });

  it("rounds ties two ways", () => {
    expect([5n, 15n, 25n, -25n].map((v) => applyRate(v, 1n, 10n, "halfUp"))).toEqual([1n, 2n, 3n, -3n]);
    expect([5n, 15n, 25n, -25n].map((v) => applyRate(v, 1n, 10n, "halfEven"))).toEqual([0n, 2n, 2n, -2n]);
  });
});
