import { fakeClock, settle } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import {
  BUDGETS,
  budgetTradeoff,
  clockYield,
  processAll,
  processChunked,
} from "./long-tasks-and-yield.js";

const ITEMS = 10_000;
const BUDGET = 8;
const items = Array.from({ length: ITEMS }, (_, i) => i);

async function main() {
  const clockAll = fakeClock(0);
  const all = processAll(items, (x) => x * 2, clockAll, 1);

  const clockChunk = fakeClock(0);
  const chunked = await settle(
    clockChunk,
    processChunked(items, (x) => x * 2, BUDGET, clockChunk, clockYield(clockChunk), 1),
    ITEMS * 2,
  );

  const maxSpanAll = Math.max(0, ...all.taskSpansMs);
  const maxSpanChunk = Math.max(0, ...chunked.taskSpansMs);

  section(`SIMULATION: ${ITEMS} items, 1 ms cost each; chunk budget ${BUDGET} ms`);
  section("[1/3] One long task vs cooperative chunks");
  table(
    ["strategy", "yields", "max task span ms", "chunks"],
    [
      ["processAll", all.yields, maxSpanAll, all.taskSpansMs.length],
      ["processChunked", chunked.yields, maxSpanChunk, chunked.taskSpansMs.length],
    ],
  );
  section("[2/3] What changed");
  section("  processAll held the thread for the full item count with 0 yields.");
  section(`  Chunking yielded ${chunked.yields} times so input could run between slices.`);
  section("[3/3] Choosing the chunk budget for 10 s of work, with 0.5 ms of other work at each yield");
  const bt = BUDGETS.map((b) => ({ b, ...budgetTradeoff(ITEMS, 1, b) }));
  table(
    ["budget ms", "yields", "total ms", "worst click wait ms", "mean click wait ms"],
    bt.map((r) => [String(r.b), String(r.yields), String(r.totalMs), String(r.worstWaitMs), String(r.meanWaitMs)]),
  );
  result([
    `processAll max span ${maxSpanAll} ms (0 yields); chunked max span ${maxSpanChunk} ms (${chunked.yields} yields).`,
    `${ITEMS} items: chunking trades a little overhead for responsiveness.`,
    `budget 2 ms: ${bt[0]!.yields} yields, ${bt[0]!.totalMs} ms in total, clicks wait ${bt[0]!.worstWaitMs} ms at worst; 8 ms: ${bt[1]!.totalMs} ms and ${bt[1]!.worstWaitMs}; 50 ms: ${bt[2]!.totalMs} and ${bt[2]!.worstWaitMs}; 500 ms: ${bt[3]!.totalMs} and ${bt[3]!.worstWaitMs}.`,
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
