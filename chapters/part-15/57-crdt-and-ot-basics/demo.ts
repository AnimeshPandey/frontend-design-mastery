import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DELIVERY, createRga, deliver, hops, liveEdits, runSeed } from "./crdt-and-ot-basics.js";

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
section("[1/3] After every edit has arrived everywhere");
table(
  ["merge strategy", "replicas agree", "every edit kept"],
  [
    ["index edits applied as they arrive (OT without transform)", `${tally.index[0]} of ${SEEDS}`, `${tally.index[1]} of ${SEEDS}`],
    ["last writer wins on the whole document", `${tally.lww[0]} of ${SEEDS}`, `${tally.lww[1]} of ${SEEDS}`],
    ["sequence CRDT (ids and parents)", `${tally.crdt[0]} of ${SEEDS}`, `${tally.crdt[1]} of ${SEEDS}`],
  ],
);
section(`[2/3] Two people type "hello" and "world" at the same spot: both replicas read "${a.text()}" and "${b.text()}"`);
section(`  The CRDT keeps deleted characters as tombstones: on average ${(tombstones / SEEDS).toFixed(2)} per document here.`);
const SESSIONS = 500;
const live = DELIVERY.map((d) => ({ how: d.how, agree: 0, lost: 0, held: 0, ms: 0 }));
for (let s = 0; s < SESSIONS; s++) {
  const rng = mulberry32(s);
  const keys = liveEdits(rng);
  const lat = hops(rng, keys.length);
  DELIVERY.forEach((d, i) => {
    const r = deliver(keys, lat, d);
    const x = live[i]!;
    [x.agree, x.lost, x.held, x.ms] = [x.agree + (r.agree ? 1 : 0), x.lost + r.lost, Math.max(x.held, r.held), x.ms + r.ms];
  });
}
section(`[3/3] Three people edit one paragraph live, 20 keys each, and messages between peers can overtake each other: ${SESSIONS} sessions`);
table(
  ["how edits are delivered", "replicas agree", "edits skipped (mean)", "edits held (worst)", "ms to reach others (mean)"],
  live.map((x) => [x.how, `${x.agree} of ${SESSIONS}`, (x.lost / SESSIONS).toFixed(2), String(x.held), (x.ms / SESSIONS).toFixed(1)]),
);
result([
  `index edits: replicas agree in ${tally.index[0]} of ${SEEDS} orders; last writer wins agrees in ${tally.lww[0]} but keeps every edit in ${tally.lww[1]}.`,
  `sequence CRDT: agrees and keeps every edit in ${tally.crdt[1]} of ${SEEDS} orders.`,
  `live editing: on arrival replicas agree in ${live[0]!.agree} of ${SESSIONS} sessions, in sender order ${live[1]!.agree}; holding each edit for its parent or target ${live[2]!.agree} at ${(live[2]!.ms / SESSIONS).toFixed(1)} ms; a server relay ${live[3]!.agree} at ${(live[3]!.ms / SESSIONS).toFixed(1)} ms.`,
]);
