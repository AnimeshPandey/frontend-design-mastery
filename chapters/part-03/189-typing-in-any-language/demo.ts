import { result, section, table } from "../../../lib/demo-format.js";
import { isSubmitEnter, keepCaret, lengths, matchKey, truncateGraphemes, type KeyLike } from "./typing-in-any-language.js";

section("MODEL: keyboard events in the orders the sources describe; no browser, no input method");

section("[1/4] The Enter that picks a word is not the Enter that sends");
/** One person: compose a word, press Enter to take it, then press Enter to send. */
const send: KeyLike = { key: "Enter", keyCode: 13, isComposing: false };
const orders: Array<[string, KeyLike[]]> = [
  ["keydown, then compositionend", [{ key: "Enter", keyCode: 229, isComposing: true }, send]],
  ["compositionend, then keydown", [{ key: "Enter", keyCode: 229, isComposing: false }, send]],
];
const rules: Array<[string, (event: KeyLike) => boolean]> = [
  ['key === "Enter"', (event) => event.key === "Enter"],
  ["and not isComposing", (event) => event.key === "Enter" && !event.isComposing],
  ["isSubmitEnter (also 229)", isSubmitEnter],
];
table(
  ["rule", ...orders.map(([label]) => label)],
  rules.map(([label, rule]) => [label, ...orders.map(([, events]) => `${events.filter(rule).length} sent`)]),
);
result(["the person meant to send 1 message"]);

section("[2/4] Four ways to count");
const samples: Array<[string, string]> = [
  ["café, composed", "caf\u00e9"],
  ["café, decomposed", "cafe\u0301"],
  ["flag of India", "\u{1F1EE}\u{1F1F3}"],
  ["family of three", "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}"],
  ["Hindi की", "\u0915\u0940"],
];
table(
  ["text", "code units", "code points", "graphemes", "UTF-8 bytes"],
  samples.map(([label, text]) => {
    const n = lengths(text);
    return [label, n.units, n.points, n.graphemes, n.bytes];
  }),
);
const greeting = "Hi \u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
console.log("");
table(
  ["keep 4 of the greeting with", "what is left"],
  [
    ["slice(0, 4)", JSON.stringify(greeting.slice(0, 4))],
    ["truncateGraphemes(text, 4)", JSON.stringify(truncateGraphemes(greeting, 4))],
  ],
);
result(["one family is 8 code units, 5 code points, 18 bytes and 1 character to a reader"]);

section("[3/4] Where the caret goes after reformatting");
const fours = (digits: string) => digits.replace(/(.{4})(?=.)/g, "$1 ");
const mark = (value: string, caret: number) => `${value.slice(0, caret)}|${value.slice(caret)}`;
const edits: Array<[string, string, number]> = [
  ["typed 9 after the 4th digit", "12349 5678", 5],
  ["typed 9 after the 2nd digit", "12934 5678", 3],
  ["deleted the 6th digit", "1234 578", 6],
];
let kept = 0;
let same = 0;
table(
  ["edit", "caret jumps to the end", "same offset", "count the digits"],
  edits.map(([label, typed, caret]) => {
    const right = keepCaret(typed, caret, fours);
    const digits = typed.slice(0, caret).replace(/\D/g, "").length;
    const holds = (at: number) => right.value.slice(0, at).replace(/\D/g, "").length === digits;
    if (holds(caret)) same += 1;
    if (holds(right.caret)) kept += 1;
    return [label, mark(right.value, right.value.length), mark(right.value, caret), mark(right.value, right.caret)];
  }),
);
result([`the same offset is right in ${same} of ${edits.length} edits, counting digits in ${kept}`]);

section("[4/4] Matching without changing the word");
const stripAll = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const pairs: Array<[string, string, string]> = [
  ["composed and decomposed", "Zo\u00eb", "Zoe\u0308"],
  ["French, accent left out", "cr\u00e8me", "creme"],
  ["Japanese: school, another word", "がっこう", "かっこう"],
  ["Hindi: day, gift", "दिन", "दान"],
];
const word = (match: boolean) => (match ? "match" : "differ");
table(
  ["pair", "===", "strip every mark", "matchKey"],
  pairs.map(([label, a, b]) => [label, word(a === b), word(stripAll(a) === stripAll(b)), word(matchKey(a) === matchKey(b))]),
);
result(["stripping every mark makes 2 pairs of different words match"]);
