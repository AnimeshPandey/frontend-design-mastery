import { result, section, table } from "../../../lib/demo-format.js";
import { all, allByLength, allByPush } from "./promise-combinators.js";

type Combine = (inputs: Promise<string>[]) => Promise<string[]>;

const ticks = async () => {
  for (let i = 0; i < 10; i++) await null;
};

/** Create the requests, then settle them in the given order. */
async function run(combine: Combine, size: number, order: number[], failAt?: number): Promise<string> {
  const settle: (() => void)[] = [];
  const inputs = Array.from({ length: size }, (_, i) => {
    return new Promise<string>((resolve, reject) => {
      settle[i] = () => (i === failAt ? reject(new Error(`r${i}`)) : resolve(`r${i}`));
    });
  });
  let seen = "never settles";
  combine(inputs).then(
    (values) => (seen = `[${Array.from(values, (v) => v ?? "hole").join(" ")}]`),
    (error: Error) => (seen = `rejects ${error.message}`),
  );
  for (const i of order) {
    settle[i]!();
    await ticks();
  }
  await ticks();
  return seen;
}

const CASES: [string, number, number[], number?][] = [
  ["finish in order", 3, [0, 1, 2]],
  ["first request is slow", 3, [1, 2, 0]],
  ["last request is fastest", 3, [2, 0, 1]],
  ["second request fails", 3, [0, 1, 2], 1],
  ["no requests", 0, []],
];
const VERSIONS: Combine[] = [allByPush, allByLength, all, (inputs) => Promise.all(inputs)];

section("MODEL: three requests, settled in a chosen order");

section("[1/1] What each version hands the caller");
const rows: string[][] = [];
for (const [name, size, order, failAt] of CASES) {
  const cells = [];
  for (const version of VERSIONS) cells.push(await run(version, size, order, failAt));
  rows.push([name, ...cells]);
}
table(["case", "push", "results.length", "count what is left", "Promise.all"], rows);

const wrong = (column: number) => rows.filter((r) => r[column] !== r[4]).length;
result([
  `against Promise.all, collecting with push is wrong in ${wrong(1)} of ${rows.length} cases,`,
  `checking results.length in ${wrong(2)}, and counting what is left in ${wrong(3)}.`,
]);
