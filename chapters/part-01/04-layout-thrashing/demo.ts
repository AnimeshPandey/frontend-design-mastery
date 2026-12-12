import { result, section, table } from "../../../lib/demo-format.js";
import { MEASURES, batchedReadWrite, frameLayout, interleavedReadWrite } from "./layout-thrashing.js";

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
section("[3/3] Resizing 50 rows a frame on a 5,000-node page: what each layout costs");
const fl = MEASURES.map((m) => ({ how: m.how, ...frameLayout(50, m) }));
table(
  ["measuring", "forced layouts", "nodes laid out", "layout ms per frame"],
  fl.map((r) => [r.how, String(r.forced), String(r.nodes), String(r.ms)]),
);
result([
  `interleaved ${thrash.layouts} layouts; batched ${batched.layouts} layout.`,
  `Same ${N} writes and reads — order decides whether you thrash.`,
  `resizing 50 rows a frame: interleaved ${fl[0]!.ms} ms of layout, batched ${fl[1]!.ms}, interleaved inside contained rows ${fl[2]!.ms}, sizes from ResizeObserver ${fl[3]!.ms} with ${fl[3]!.forced} forced layouts; the frame budget is 16.7 ms.`,
]);
