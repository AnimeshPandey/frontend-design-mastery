import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { applyChange, booleanStates, CHANGES, classify, makeApi, unionStates } from "./component-api-design.js";

const FLAGS = ["primary", "secondary", "danger", "ghost", "small", "large", "loading", "disabled", "iconOnly", "fullWidth"];
const EXCLUSIVE = [["primary", "secondary", "danger", "ghost"], ["small", "large"]];
const bools = booleanStates(FLAGS, EXCLUSIVE);
const unions = unionStates(FLAGS, EXCLUSIVE);

section("MODEL: a Button's props, a Card's optional parts, and random changes to a component's props");
section("[1/3] Button: 4 variants, 2 sizes, loading, disabled, iconOnly, fullWidth");
table(["API", "states the type accepts", "meaningful states", "nonsense states accepted"], [
  [`${FLAGS.length} boolean props`, bools.possible, bools.valid, bools.possible - bools.valid],
  ['variant: "primary" | … , size: "sm" | "md" | "lg", 4 booleans', unions, unions, 0],
]);

const SLOTS = [4, 6, 8, 10];
section("[2/3] Card with k optional parts (header, media, body, footer, …): layouts the component itself must handle");
table(["optional parts", "one component with a prop per part", "compound parts (<Card.Header> …)"], SLOTS.map((k) => [k, 2 ** k, k]));

const rng = mulberry32(68);
const base = makeApi(rng, 8);
const perKind = CHANGES.map((kind) => {
  const { bump, reasons } = classify(base, applyChange(rng, base, kind));
  return [kind, bump, reasons[0] ?? "no prop changed"];
});
section("[3/3] Classifying a change to a component's props as a semver bump");
table(["change", "bump", "first reason"], perKind);

const RANDOM = 1_000;
const r2 = mulberry32(6_800);
let majors = 0;
let silent = 0;
for (let i = 0; i < RANDOM; i++) {
  const kind = CHANGES[r2.int(0, CHANGES.length - 1)]!;
  const api = makeApi(r2, 8);
  const { bump, reasons } = classify(api, applyChange(r2, api, kind));
  if (bump !== "major") continue;
  majors++;
  if (!reasons.some((x) => x.startsWith("removed"))) silent++;
}
section(`${RANDOM} random changes: ${majors} are breaking, and ${silent} of those remove no prop`);

result([
  `${FLAGS.length} boolean props accept ${bools.possible} states of which ${bools.valid} mean something; unions for variant and size accept exactly ${unions}.`,
  `a Card with 10 optional parts has ${2 ** 10} layouts to handle as props, 10 as compound parts.`,
  `of ${RANDOM} random prop changes ${majors} are breaking, and ${silent} of them (${((silent / majors) * 100).toFixed(1)}%) remove nothing: they narrow a union, add a required prop or make one required.`,
]);
