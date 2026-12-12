import { result, section, table } from "../../../lib/demo-format.js";
import { PLURAL_LOCALES, PLURAL_PICKERS, formatMessage, unsafeConcat, wrongPlurals } from "./icu-messages.js";

const en = {
  carts: { one: "{count} item", other: "{count} items" },
  hello: "Hello, {name}!",
};
const pl = {
  carts: {
    one: "{count} element",
    few: "{count} elementy",
    many: "{count} elementów",
    other: "{count} elementów",
  },
};

const rows = [
  ["en", 1, formatMessage(en, "carts", { count: 1 }, "en").text],
  ["en", 5, formatMessage(en, "carts", { count: 5 }, "en").text],
  ["pl", 1, formatMessage(pl, "carts", { count: 1 }, "pl").text],
  ["pl", 3, formatMessage(pl, "carts", { count: 3 }, "pl").text],
  ["pl", 5, formatMessage(pl, "carts", { count: 5 }, "pl").text],
];

const unsafe = unsafeConcat(["<img src=x onerror=alert(1)>", " hi"]);
const safe = formatMessage(en, "hello", { name: "<img src=x onerror=alert(1)>" }, "en");

section("SIMULATION: ICU plurals EN/PL + safe interpolation");
section("[1/3] Plural forms");
table(["locale", "count", "message"], rows);
section("[2/3] Interpolation safety");
table(
  ["path", "sink/escaped", "text preview"],
  [
    ["unsafe concat", "sink open", unsafe.slice(0, 24)],
    ["formatter", safe.escaped, safe.text.slice(0, 40)],
  ],
);
section("[3/3] Plural category for counts 0 to 100: wrong picks per locale, against CLDR (Intl.PluralRules)");
const plural = PLURAL_PICKERS.map((p) => ({ how: p.how, wrong: wrongPlurals(p.pick) }));
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
table(
  ["plural rule", ...PLURAL_LOCALES, `wrong of ${101 * PLURAL_LOCALES.length}`],
  plural.map((r) => [r.how, ...r.wrong.map(String), String(total(r.wrong))]),
);
result([
  `PL few(3)="${rows[3]?.[2] ?? ""}"; escaped=${safe.escaped} in safe hello.`,
  "ICU-like plural/select + escaped interpolation.",
  `wrong plural forms for 0..100 in 5 locales: English rule ${total(plural[0]!.wrong)}; hand-written Slavic rules ${total(plural[1]!.wrong)} (ru ${plural[1]!.wrong[3]}); one locale's rule reused elsewhere ${total(plural[2]!.wrong)}; Intl.PluralRules ${total(plural[3]!.wrong)}.`,
]);
