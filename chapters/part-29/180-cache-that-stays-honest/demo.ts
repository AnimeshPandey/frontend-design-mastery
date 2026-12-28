import { section, table, result } from "../../../lib/demo-format.js";
import { POLICIES, stampede, writeDuringRead } from "./cache-that-stays-honest.js";

const rows: Array<Array<string | number>> = [];
for (const policy of POLICIES) {
  const reads = await stampede(policy, 100);
  const { lateReader, cached } = await writeDuringRead(policy);
  rows.push([policy, reads, lateReader, cached]);
}

section("100 callers miss at once, then a price changes from 10 to 12 during a read");
table(["policy", "database reads", "late reader got", "cache serves"], rows);

result([
  "sharing one load stops the stampede",
  "it also hands the old price to a caller who arrived after the change",
  "a generation number per key refuses the old fill and starts a new load",
]);
