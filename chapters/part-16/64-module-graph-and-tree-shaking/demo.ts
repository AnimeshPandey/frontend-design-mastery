import { result, section, table } from "../../../lib/demo-format.js";
import { app, bundle, instances, makeLibrary, type Mod, type SideEffectsField } from "./module-graph-and-tree-shaking.js";

const COMPONENTS = [
  "Button", "Input", "Select", "Checkbox", "Radio", "Switch", "Slider", "Tabs", "Dialog", "Drawer",
  "Popover", "Tooltip", "Menu", "Toast", "Alert", "Badge", "Avatar", "Card", "Table", "Pagination",
  "Breadcrumb", "Stepper", "Accordion", "Calendar", "DatePicker", "TimePicker", "Combobox", "Chip", "Tag", "Progress",
  "Spinner", "Skeleton", "Divider", "Grid", "Stack", "Text", "Icon", "Link", "Form", "Sheet",
];
const SIZE = 12_000;
const kb = (bytes: number) => `${(bytes / 1000).toFixed(1)} KB`;
const register: Mod = { id: "ui/register", size: 1_500, exports: [], sideEffects: true, imports: [] };

const run = (field: SideEffectsField, entry: Mod) => {
  const b = bundle([...makeLibrary(COMPONENTS, SIZE, field, [register]), entry], "app");
  return { ...b, lib: b.bytes - entry.size, reachedLib: b.reached.length - 1 };
};

const viaBarrel = app([{ from: "ui", names: ["Button"] }]);
const direct = app([{ from: "ui/button", names: ["Button"] }]);
const rows = [
  { how: 'import { Button } from "ui"', field: "not set", r: run(true, viaBarrel) },
  { how: 'import { Button } from "ui"', field: "false", r: run(false, viaBarrel) },
  { how: 'import { Button } from "ui/button"', field: "not set", r: run(true, direct) },
];

section(`MODEL: a ${COMPONENTS.length}-component UI library, ${kb(SIZE)} per component, re-exported from one index (a barrel)`);
section("[1/3] The app uses one component");
table(
  ["import", "sideEffects", "modules reached", "modules bundled", "library code bundled"],
  rows.map(({ how, field, r }) => [how, field, r.reachedLib, r.included.length - 1, kb(r.lib)]),
);

const withRegister = app([{ from: "ui", names: ["Button"] }, { from: "ui/register", names: [] }]);
const fields: Array<[string, SideEffectsField]> = [
  ["not set", true],
  ["false", false],
  ['["ui/register"]', ["ui/register"]],
];
const reg = fields.map(([label, field]) => {
  const r = run(field, withRegister);
  return { label, defined: r.included.includes("ui/register"), lib: r.lib };
});
section('[2/3] The app also runs import "ui/register", which defines a custom element');
table(
  ["sideEffects", "custom element defined", "library code bundled"],
  reg.map((r) => [r.label, r.defined ? "yes" : "no", kb(r.lib)]),
);

const both: Array<"import" | "require"> = ["import", "require"];
const shapes = [
  { name: "dual: import → index.mjs, require → index.cjs", n: instances({ import: "./index.mjs", require: "./index.cjs" }, both) },
  { name: "ESM wrapper re-exporting index.cjs", n: instances({ import: "./wrapper.mjs", require: "./index.cjs" }, both, { "./wrapper.mjs": "./index.cjs" }) },
  { name: "ESM only (require(esm) loads it)", n: instances({ default: "./index.mjs" }, both) },
];
section("[3/3] A state library loaded by the app (import) and by a dependency (require)");
table(
  ["package shape", "copies of the state", "app's theme seen by the dependency"],
  shapes.map((s) => [s.name, s.n, s.n === 1 ? "yes" : "no"]),
);

const [barrel, shaken, one] = rows.map((r) => r.r);
result([
  `a barrel import of one component bundles ${kb(barrel!.lib)}; sideEffects: false gives ${kb(shaken!.lib)}, a direct import ${kb(one!.lib)}.`,
  `the barrel still makes the bundler reach ${shaken!.reachedLib} modules against ${one!.reachedLib}; sideEffects: false drops the custom element unless ui/register is listed;`,
  `a dual ESM/CJS package loaded both ways runs ${shapes[0]!.n} copies of its state, a wrapper or ESM-only package ${shapes[1]!.n}.`,
]);
