import { result, section, table } from "../../../lib/demo-format.js";
import { lostAt, specificityOf, winner, type Declaration, type Sheet } from "./the-cascade-as-a-function.js";

const rule = (name: string, selector: string, extra: Partial<Declaration> = {}): Declaration => ({
  name,
  specificity: specificityOf(selector),
  ...extra,
});

section("MODEL: a utility class should make the button text white");

const show = (title: string, sheets: [string, Sheet][]) => {
  section(title);
  table(
    ["the style sheet", "who wins", "the utility lost at"],
    sheets.map(([name, sheet]) => [name, winner(sheet)!.name, lostAt(sheet, "utility") ?? "it won"]),
  );
};

const button = rule("button", ".card .btn");
const utility = rule("utility", ".text-white");
show("[1/3] No layers: the component selector has two classes, the utility has one", [
  ["component first, utility last", { declarations: [button, utility] }],
  ["utility marked !important", { declarations: [button, { ...utility, important: true }] }],
]);

const layers = ["components", "utilities"];
const layered = [{ ...button, layer: "components" }, { ...utility, layer: "utilities" }];
show("[2/3] Two layers: components, then utilities", [
  ["utility in its layer", { layers, declarations: layered }],
  ["... and an unlayered element rule", { layers, declarations: [...layered, rule("third party", "button")] }],
  ["... the component uses !important", { layers, declarations: [{ ...layered[0]!, important: true }, { ...layered[1]!, important: true }] }],
]);

show("[3/3] Things that are not selectors", [
  ["a style attribute", { declarations: [utility, { name: "style attribute", inline: true }] }],
  ["an animation that holds colour", { declarations: [{ ...utility }, { name: "animation", animation: true }] }],
  ["... against an !important utility", { declarations: [{ ...utility, important: true }, { name: "animation", animation: true }] }],
]);

section("Specificity");
table(
  ["selector", "ids, classes, types"],
  [".card .btn", "#app .btn", ":where(#app) .btn", ":is(#app, main) .btn", "button:not(.a, .b.c)"].map((s) => [s, specificityOf(s).join(", ")]),
);

result([
  "specificity is the fifth question the cascade asks, not the first.",
  "layers are asked earlier, and !important turns their order around.",
]);
