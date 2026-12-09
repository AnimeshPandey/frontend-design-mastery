import { result, section, table } from "../lib/demo-format.js";
import { batchedReadWrite, interleavedReadWrite } from "./layout-thrashing.js";

const N = 500;
const thrash = interleavedReadWrite(N);
const batched = batchedReadWrite(N);

section(`SIMULATION: ${N} DOM write/read pairs on a LayoutModel`);
section("[1/3] Forced layouts: interleaved vs batched");
table(
  ["strategy", "writes", "reads", "layouts"],
  [
    ["interleaved (write→read each)", thrash.writes, thrash.reads, thrash.layouts],
    ["batched (all writes, then reads)", batched.writes, batched.reads, batched.layouts],
  ],
);
section("[2/3] What changed");
section("  Interleaving forced a synchronous layout on every iteration.");
section("  Batching dirtied once; the first read paid a single layout.");
section("[3/3] What the numbers mean");
section("  Reading geometry after writes in a loop is layout thrashing.");
result([
  `interleaved ${thrash.layouts} layouts; batched ${batched.layouts} layout.`,
  `Same ${N} writes and reads — order decides whether you thrash.`,
]);
