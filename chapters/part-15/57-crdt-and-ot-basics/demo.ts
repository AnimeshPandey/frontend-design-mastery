import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { createRga, runSeed } from "./crdt-and-ot-basics.js";

const SEEDS = 1_000;
const tally = { crdt: [0, 0], index: [0, 0], lww: [0, 0] } as Record<"crdt" | "index" | "lww", [number, number]>;
let tombstones = 0;
for (let s = 0; s < SEEDS; s++) {
  const r = runSeed(mulberry32(s));
  for (const k of ["crdt", "index", "lww"] as const) {
    if (r[k].converged) tally[k][0]++;
    if (r[k].intentKept) tally[k][1]++;
  }
  tombstones += r.crdt.tombstones;
}

const a = createRga(0, "");
const b = createRga(1, "");
const opsA = [..."hello"].map((ch, i) => a.insert(i, ch));
const opsB = [..."world"].map((ch, i) => b.insert(i, ch));
opsB.forEach((op) => a.apply(op));
opsA.forEach((op) => b.apply(op));

section(`MODEL: 3 replicas of "!@#$%", 4 concurrent edits each, every other replica's edits delivered in ${SEEDS.toLocaleString("en-US")} seeded orders`);
section("[1/2] After every edit has arrived everywhere");
table(
  ["merge strategy", "replicas agree", "every edit kept"],
  [
    ["index edits applied as they arrive (OT without transform)", `${tally.index[0]} of ${SEEDS}`, `${tally.index[1]} of ${SEEDS}`],
    ["last writer wins on the whole document", `${tally.lww[0]} of ${SEEDS}`, `${tally.lww[1]} of ${SEEDS}`],
    ["sequence CRDT (ids and parents)", `${tally.crdt[0]} of ${SEEDS}`, `${tally.crdt[1]} of ${SEEDS}`],
  ],
);
section(`[2/2] Two people type "hello" and "world" at the same spot: both replicas read "${a.text()}" and "${b.text()}"`);
section(`  The CRDT keeps deleted characters as tombstones: on average ${(tombstones / SEEDS).toFixed(2)} per document here.`);
result([
  `index edits: replicas agree in ${tally.index[0]} of ${SEEDS} orders; last writer wins agrees in ${tally.lww[0]} but keeps every edit in ${tally.lww[1]}.`,
  `sequence CRDT: agrees and keeps every edit in ${tally.crdt[1]} of ${SEEDS} orders.`,
]);
