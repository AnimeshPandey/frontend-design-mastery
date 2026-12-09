import { fakeClock, settle } from "../lib/clock.js";
import { result, section, table } from "../lib/demo-format.js";
import {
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
  section("[3/3] What the numbers mean");
  section("  Long tasks block input; budgets near a frame (~8–16 ms) keep INP healthier.");
  result([
    `processAll max span ${maxSpanAll} ms (0 yields); chunked max span ${maxSpanChunk} ms (${chunked.yields} yields).`,
    `${ITEMS} items: chunking trades a little overhead for responsiveness.`,
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
