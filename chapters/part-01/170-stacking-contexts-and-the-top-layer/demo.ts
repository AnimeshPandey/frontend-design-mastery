import { result, section, table } from "../../../lib/demo-format.js";
import { contextsAround, isAbove, type Box } from "./stacking-contexts-and-the-top-layer.js";

section("MODEL: boxes that overlap; which one is painted on top?");

section("[1/3] A menu with z-index 9999 opens inside a card. The next card comes later in the page");
const page = (card: Partial<Box>): Box => ({
  name: "page",
  children: [
    { name: "card", position: "relative", ...card, children: [{ name: "menu", position: "absolute", zIndex: 9999 }] },
    { name: "next card", position: "relative" },
  ],
});
const cards: [string, Partial<Box>][] = [
  ["position: relative", {}],
  ["... and a transform for hover", { transform: true }],
  ["... and opacity: 0.99", { opacity: 0.99 }],
  ["... and isolation: isolate", { isolate: true }],
];
const menu = cards.map(([name, card]) => {
  const tree = page(card);
  const inside = contextsAround(tree, "menu").at(-1)!;
  return [name, inside.name, isAbove(tree, "menu", "next card") ? "yes" : "no"];
});
table(["the card has", "menu's z-index counts inside", "menu above the next card"], menu);

section("[2/3] A highlight with z-index -1 should sit behind the text and above the button's own colour");
const button = (extra: Partial<Box>): Box => ({
  name: "page",
  children: [{ name: "button", position: "relative", ...extra, children: [{ name: "highlight", position: "absolute", zIndex: -1 }] }],
});
const highlight: [string, Partial<Box>][] = [
  ["position: relative", {}],
  ["... and isolation: isolate", { isolate: true }],
];
const behind = highlight.map(([name, extra]) => [name, isAbove(button(extra), "highlight", "button") ? "seen" : "hidden"]);
table(["the button has", "highlight"], behind);

section("[3/3] A modal dialog is opened from inside the card that has the transform");
const withDialog = page({ transform: true });
withDialog.children![0]!.children!.push({ name: "dialog", topLayer: 1 });
withDialog.children!.push({ name: "toast", position: "fixed", zIndex: 2147483647 });
const dialogWins = isAbove(withDialog, "dialog", "toast");
console.log(`dialog above a toast with z-index 2147483647: ${dialogWins ? "yes" : "no"}`);

result([
  `z-index 9999 put the menu on top in ${menu.filter((row) => row[2] === "yes").length} of ${menu.length} cards; the other ${menu.filter((row) => row[2] === "no").length} trapped it.`,
  `the highlight was ${behind[0]![1]} without a context on the button and ${behind[1]![1]} with one.`,
  `the modal dialog was on top: ${dialogWins ? "yes" : "no"}.`,
]);
