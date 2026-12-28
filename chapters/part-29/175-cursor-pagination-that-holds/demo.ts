import { newestFirst, pagers, readAll, type Pager, type Row } from "./cursor-pagination-that-holds.js";
import { result, section, table } from "../../../lib/demo-format.js";

const row = (id: string, created: number): Row => ({ id, created });
const start = [row("f", 60), row("e", 50), row("d", 40), row("c", 40), row("b", 20), row("a", 10)];
const add = (rows: Row[]) => [...rows, row("g", 70)];
const drop = (rows: Row[]) => rows.filter((r) => r.id !== "f");
const both = (rows: Row[]) => add(drop(rows));

// Judge only the rows that existed from the first request to the last.
function judge(name: string, pager: Pager, size: number, change: (rows: Row[]) => Row[]) {
  const seen = readAll(start, pager, size, change);
  const stayed = change(start).filter((r) => start.some((s) => s.id === r.id)).sort(newestFirst);
  const twice = seen.filter((id, i) => seen.indexOf(id) !== i);
  const missed = stayed.filter((r) => !seen.includes(r.id)).map((r) => r.id);
  const outcome = twice.length ? "REPEATS" : missed.length ? "SKIPS" : "holds";
  return [name, twice.join(" ") || "none", missed.join(" ") || "none", outcome];
}

const rows = [
  judge("offset, a row is added", pagers.offset, 2, add),
  judge("offset, a row is deleted", pagers.offset, 2, drop),
  judge("time cursor, two rows share a time", pagers.time, 3, (all) => all),
  judge("time and id cursor, add and delete", pagers.keyset, 3, both),
];

section("six rows, newest first, read page by page; the data changes after page one");
table(["way, and what happens", "seen twice", "missed", "outcome"], rows);
result([
  `${rows.filter((r) => r[3] !== "holds").length} of the ${rows.length} ways lose or repeat a row that never changed.`,
  "A cursor must name a position in a complete order, so end the sort with a unique column.",
]);
