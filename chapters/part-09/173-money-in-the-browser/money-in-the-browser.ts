// Money as a whole number of minor units (cents, fils, yen) held in a bigint.
// The number of minor units per currency is data that belongs to the system
// you send the amount to. It is passed in, never guessed from the formatter.

export type DigitTable = Readonly<Record<string, number>>;

/** A few entries of the ISO 4217 list published on 17 September 2026. */
export const ISO_4217: DigitTable = { USD: 2, EUR: 2, JPY: 0, KWD: 3, HUF: 2, IDR: 2, COP: 2, ISK: 0 };

export function digitsFor(currency: string, table: DigitTable): number {
  // hasOwn, so that "toString" or "constructor" is not read off the prototype.
  const digits = Object.hasOwn(table, currency) ? table[currency] : undefined;
  if (digits === undefined) throw new RangeError(`no minor unit entry for ${currency}`);
  return digits;
}

/** "1234.5" with 2 digits is 123450n. No Number is involved, so nothing is rounded. */
export function toMinorUnits(text: string, digits: number): bigint {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) throw new SyntaxError(`not a plain decimal: ${text}`);
  const [, sign, whole, fraction = ""] = match;
  if (fraction.length > digits) throw new RangeError(`${text} has more than ${digits} decimal places`);
  const value = BigInt(whole + fraction.padEnd(digits, "0"));
  return sign ? -value : value;
}

/** 5n with 2 digits is "0.05". */
export function toDecimalString(minor: bigint, digits: number): string {
  const sign = minor < 0n ? "-" : "";
  const text = String(minor < 0n ? -minor : minor).padStart(digits + 1, "0");
  const cut = text.length - digits;
  return digits === 0 ? sign + text : `${sign}${text.slice(0, cut)}.${text.slice(cut)}`;
}

/** Intl places the symbol and the separators. The digits come from your table. */
export function formatMoney(minor: bigint, currency: string, locale: string, digits: number): string {
  const format = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  // A string is formatted as an exact decimal. A Number would round large amounts.
  return format.format(toDecimalString(minor, digits) as `${number}`);
}

/**
 * Reads what a person typed in their own locale. Returns undefined rather than a
 * guess: "1.50" in German is not one and a half, and it is not one hundred and fifty.
 */
export function parseTyped(typed: string, locale: string, digits: number): bigint | undefined {
  const format = new Intl.NumberFormat(locale, { useGrouping: "always", maximumFractionDigits: 0 });
  const parts = new Intl.NumberFormat(locale, { useGrouping: "always" }).formatToParts(-1234567.5);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const localDigits = [...new Intl.NumberFormat(locale, { useGrouping: false }).format(9876543210n)].reverse();

  // Keyboards type a plain space, apostrophe and hyphen where locales print other characters.
  const plain = (text: string) =>
    [...text]
      .map((char) => {
        const digit = localDigits.indexOf(char);
        if (digit >= 0) return String(digit);
        if (/\s/u.test(char)) return " ";
        if (char === "\u2019") return "'";
        if (char === "\u2212") return "-";
        return char;
      })
      .join("")
      .replace(/[\u061c\u200e\u200f]/g, ""); // invisible direction marks

  const text = plain(typed).trim();
  const group = plain(part("group"));
  const [whole = "", fraction, extra] = text.split(plain(part("decimal")));
  if (extra !== undefined) return undefined;

  const unsigned = whole.replace(/^-/, "");
  const bare = group ? unsigned.split(group).join("") : unsigned;
  if (!/^\d+$/.test(bare)) return undefined;
  // A group separator is only accepted where the locale itself would put it.
  if (bare !== unsigned && plain(format.format(BigInt(bare))) !== unsigned) return undefined;
  if (fraction !== undefined && (!/^\d+$/.test(fraction) || fraction.length > digits)) return undefined;

  return toMinorUnits(`${whole.startsWith("-") ? "-" : ""}${bare}${fraction ? `.${fraction}` : ""}`, digits);
}

/** Splits a total by weights. The shares always add up to the total. */
export function allocate(total: bigint, weights: readonly bigint[]): bigint[] {
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum <= 0n || weights.some((w) => w < 0n)) throw new RangeError("weights must be positive in total and never negative");
  const amount = total < 0n ? -total : total;
  const shares = weights.map((w) => (amount * w) / sum);
  const remainders = weights.map((w) => (amount * w) % sum);
  let left = amount - shares.reduce((a, b) => a + b, 0n);
  // One unit each to the largest remainders; ties go to the earlier share.
  const order = remainders.map((r, i) => [r, i] as const).sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] > b[0] ? -1 : 1));
  for (const [, i] of order) {
    if (left === 0n) break;
    shares[i]! += 1n;
    left -= 1n;
  }
  return total < 0n ? shares.map((s) => -s) : shares;
}

export type Rounding = "halfUp" | "halfEven";

/** minor × numerator / denominator, rounded once. Ties in halfUp go away from zero. */
export function applyRate(minor: bigint, numerator: bigint, denominator: bigint, rounding: Rounding): bigint {
  if (denominator <= 0n) throw new RangeError("denominator must be positive");
  const product = minor * numerator;
  const size = product < 0n ? -product : product;
  const quotient = size / denominator;
  const twice = (size % denominator) * 2n;
  const up = twice > denominator || (twice === denominator && (rounding === "halfUp" || quotient % 2n === 1n));
  const result = quotient + (up ? 1n : 0n);
  return product < 0n ? -result : result;
}


/** Challenge 1: tax rounded on each line and added, and rounded once on the total. */
export function taxByLineAndByTotal(
  lines: readonly bigint[],
  numerator: bigint,
  denominator: bigint,
): { byLine: bigint; byTotal: bigint } {
  const add = (a: bigint, b: bigint) => a + b;
  const byLine = lines.map((line) => applyRate(line, numerator, denominator, "halfUp")).reduce(add, 0n);
  const byTotal = applyRate(lines.reduce(add, 0n), numerator, denominator, "halfUp");
  return { byLine, byTotal };
}

/** Challenge 2: a refund split in the proportion each person paid. */
export function splitRefund(paid: readonly bigint[], refund: bigint): bigint[] {
  const total = paid.reduce((a, b) => a + b, 0n);
  if (refund < 0n || refund > total) throw new RangeError("refund must be between zero and what was paid");
  return refund === 0n ? paid.map(() => 0n) : allocate(refund, paid);
}
