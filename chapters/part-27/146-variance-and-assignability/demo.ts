import { readFileSync } from "node:fs";
import { join } from "node:path";
import { result, section, table } from "../../../lib/demo-format.js";
import { score, type Probe } from "../../../lib/typecheck.js";
import { addAnimal, rex, tom, type Animal, type Dog } from "./variance-and-assignability.js";

const source = readFileSync(join(import.meta.dirname, "variance-and-assignability.ts"), "utf8");
const imports =
  "addAnimal, names, rex, tom, withOptions, type Animal, type Consumer, type Dog, type MethodOfAnimals, type MethodSink, type Producer, type PropertyOfAnimals, type PropertySink";

/** `wrong` marks the assignments that are bugs, whatever the compiler thinks. */
const PROBES: [name: string, probe: Probe][] = [
  ["Dog[] passed as Animal[], then written to", { wrong: true, code: "{ const dogs: Dog[] = [rex]; addAnimal(dogs, tom); }" }],
  ["Dog[] passed as readonly Animal[]", { wrong: false, code: "{ const dogs: Dog[] = [rex]; names(dogs); }" }],
  ["Dog handler where an Animal handler is needed (method)", { wrong: true, code: "{ const s: MethodOfAnimals = { handle(d: Dog) { d.bark(); } }; }" }],
  ["Dog handler where an Animal handler is needed (property)", { wrong: true, code: "{ const s: PropertyOfAnimals = { handle: (d: Dog) => d.bark() }; }" }],
  ["Animal handler where a Dog handler is needed (method)", { wrong: false, code: "{ const s: MethodSink = { handle(a: Animal) { a.name; } }; }" }],
  ["Animal handler where a Dog handler is needed (property)", { wrong: false, code: "{ const s: PropertySink = { handle: (a: Animal) => a.name }; }" }],
  ["Producer<Dog> used as Producer<Animal>", { wrong: false, code: "{ const d: Producer<Dog> = { make: () => rex }; const a: Producer<Animal> = d; }" }],
  ["Producer<Animal> used as Producer<Dog>", { wrong: true, code: "{ const a: Producer<Animal> = { make: () => tom }; const d: Producer<Dog> = a; }" }],
  ["Consumer<Dog> used as Consumer<Animal>", { wrong: true, code: "{ const d: Consumer<Dog> = { take: (x) => x.bark() }; const a: Consumer<Animal> = d; }" }],
  ["misspelt option in a literal", { wrong: true, code: "withOptions({ retrys: 0 });" }],
  ["misspelt option through a variable", { wrong: true, code: "{ const o = { retrys: 0, timeoutMs: 1 }; withOptions(o); }" }],
];

section("MODEL: which assignments the compiler allows");

section("[1/3] Every probe under strict mode");
const verdicts = PROBES.map(([name, probe]) => {
  const s = score(source, imports, [probe]);
  const rejected = s.caught + s.falseAlarms > 0;
  return { name, unsafe: probe.wrong, rejected };
});
table(
  ["assignment", "a bug", "compiler"],
  verdicts.map((v) => [v.name, v.unsafe ? "yes" : "no", v.rejected ? "rejects" : "accepts"]),
);
const unsafe = verdicts.filter((v) => v.unsafe);
const missed = unsafe.filter((v) => !v.rejected);
console.log(`  Buggy assignments accepted: ${missed.length} of ${unsafe.length}.`);

section("[2/3] The same property probe with strictFunctionTypes off");
const property = PROBES[3]![1];
const loose = score(source, imports, [property], ["--strictFunctionTypes", "false"]);
console.log(`  Dog handler as a function property: ${loose.caught ? "rejects" : "accepts"}.`);

section("[3/3] One accepted assignment, run");
const dogs: Dog[] = [rex];
addAnimal(dogs, tom as Animal);
let outcome = "no error";
try {
  dogs.map((d) => d.bark());
} catch (error) {
  outcome = `${(error as Error).constructor.name}: ${(error as Error).message}`;
}
console.log(`  dogs.length = ${dogs.length}; dogs.map((d) => d.bark()) -> ${outcome}`);

result([
  `${missed.length} of ${unsafe.length} buggy assignments compile under strict mode.`,
  "written as a function property, the handler is checked; written as a method, it is not.",
]);
