import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { IMPORT, SELECT, UNDO, bulkEdit, files, imports, selections, undo, wrongImports } from "./bulk-imports-and-operations.js";

section("MODEL: the CSV importer and bulk actions of a CRM whose customers move tens of thousands of records at a time");

section("[1/3] 100 imports of 50,000 rows; 2% of rows are bad; 0.1% of requests fail after the server saved them; 10% of people close the tab partway and run the file again");
const fs = files(mulberry32(122), 100);
const im = IMPORT.map((p) => ({ how: p.how, ...imports(fs, p) }));
table(
  ["how the file gets in", "duplicate rows per import", "rows written before the errors could be fixed", "seconds until the first error shows", "seconds until every error shows"],
  im.map((r) => [r.how, r.duplicates.toFixed(0), r.written.toFixed(0), r.firstError.toFixed(2), r.allErrors.toFixed(0)]),
);

section("[2/3] 100 times someone filters to 12,000 rows, selects all and reassigns them; others edit each row about once a day; the job takes 10 minutes");
const ss = selections(mulberry32(1221), 100);
const be = SELECT.map((p) => ({ how: p.how, ...bulkEdit(ss, p) }));
table(
  ["what select all sends", "rows the user meant but not changed", "rows changed that no longer matched", "rows changed that the user never saw", "seconds before the job starts"],
  be.map((r) => [r.how, r.missed.toFixed(0), r.stale.toFixed(1), r.unseen.toFixed(1), String(r.wait)]),
);

section("[3/3] 100 imports found to be wrong 0-7 days later; 60% of their rows were new and 40% updated existing records; others kept editing");
const ws = wrongImports(mulberry32(1222), 100);
const ud = UNDO.map((p) => ({ how: p.how, ...undo(ws, p) }));
table(
  ["how a wrong import is undone", "rows left wrong with no one told", "rows listed for a person to check", "other people's edits lost", "hours until fixed"],
  ud.map((r) => [r.how, r.silent.toFixed(0), r.listed.toFixed(0), r.lost.toFixed(0), r.hours.toFixed(1)]),
);

result([
  `row-by-row imports from the browser created ${im[1]!.duplicates.toFixed(0)} duplicate rows per import, almost all from people running the file again after closing the tab; keyed batches created none; checking the whole file in a worker showed every error in ${im[3]!.allErrors.toFixed(0)} s before anything was written, against ${im[2]!.allErrors.toFixed(0)} s and ${im[2]!.written.toFixed(0)} rows already written for batches`,
  `select all that sent the current page missed ${be[0]!.missed.toFixed(0)} of 12,000 rows; fetching every id first made the user wait ${be[1]!.wait} s and changed ${be[1]!.stale.toFixed(1)} rows that no longer matched; re-running the filter per batch changed ${be[2]!.unseen.toFixed(1)} rows the user never saw; fixing the ids at confirmation and re-checking each changed none of either`,
  `restoring a backup took ${ud[0]!.hours.toFixed(1)} hours and lost ${ud[0]!.lost.toFixed(0)} edits per wrong import; deleting created rows left ${ud[1]!.silent.toFixed(0)} updated rows wrong with no one told; restoring old values from a change log lost ${ud[2]!.lost.toFixed(0)} later edits, and skipping edited rows listed ${ud[3]!.listed.toFixed(0)} for review and lost none`,
]);
