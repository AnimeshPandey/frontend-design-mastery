import { result, section, table } from "../../../lib/demo-format.js";
import { ISO_4217, allocate, applyRate, parseTyped, toDecimalString, toMinorUnits } from "./money-in-the-browser.js";

section("MODEL: Money In the Browser");

const show = (minor: bigint) => toDecimalString(minor, 2);
const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n);

section("[1/4] A Number is a binary fraction");
table(
  ["expression", "value"],
  [
    ["0.1 + 0.2", String(0.1 + 0.2)],
    ["19.99 * 100", String(19.99 * 100)],
    ["(1.005).toFixed(2)", (1.005).toFixed(2)],
    ['toMinorUnits("19.99", 2)', String(toMinorUnits("19.99", 2))],
  ],
);

section("[2/4] Split 100.00 between three people");
const each = applyRate(10000n, 1n, 3n, "halfUp");
const naive = [each, each, each];
const fair = allocate(10000n, [1n, 1n, 1n]);
table(
  ["method", "shares", "total"],
  [
    ["round each share", naive.map(show).join(", "), show(sum(naive))],
    ["allocate", fair.map(show).join(", "), show(sum(fair))],
  ],
);

section("[3/4] The same typed text in two locales");
const read = (typed: string, locale: string) => {
  const minor = parseTyped(typed, locale, 2);
  return minor === undefined ? "refused" : show(minor);
};
table(
  ["typed", "en-US", "de-DE"],
  ["1,500", "1.500", "1.500,75", "1.50"].map((typed) => [typed, read(typed, "en-US"), read(typed, "de-DE")]),
);

section("[4/4] 1500 forint sent as minor units, with digits from two places");
const fromIso = toMinorUnits("1500", ISO_4217["HUF"]!);
const fromDisplay = toMinorUnits("1500", 0); // what Intl reported for HUF in Chromium 159
table(
  ["digits taken from", "amount sent"],
  [
    ["ISO 4217 (2)", String(fromIso)],
    ["the formatter (0)", String(fromDisplay)],
  ],
);

result([
  `three rounded shares add up to ${show(sum(naive))}; allocate adds up to ${show(sum(fair))}.`,
  `the two sources of digits for HUF differ by a factor of ${fromIso / fromDisplay}.`,
]);
