import { money, naiveImport, reconcile, verifiedImport, type Customer, type SourceRow } from "./migration-you-can-prove.js";
import { result, section, table } from "../../../lib/demo-format.js";

const row = (id: string, amount: string, date: string): SourceRow => ({ id, email: `${id}@x.test`, amount, date });
const rows = [
  row("ana", "1,200.50", "03/04/2026"), // the source writes day first
  row("ben", "80", "15/04/2026"),
  row("cy", "45.00", "31/02/2026"),
  row("di", "", "01/05/2026"),
  row("ed", "300.00", "07/06/2026"),
];
const control = { rows: 5, cents: 162_550 }; // from the customer's own report

// The job times out after writing, and the scheduler runs it again.
const quick: Customer[] = [];
naiveImport(rows, quick);
const afterOne = quick.length;
naiveImport(rows, quick);

const store = new Map<string, Customer>();
verifiedImport(rows, store, "DMY");
const rejected = verifiedImport(rows, store, "DMY");
const loaded = [...store.values()];

const total = (list: Customer[]) => money(list.reduce((sum, c) => sum + c.cents, 0));
const field = (list: Customer[], id: string, key: "joined" | "cents") => {
  const found = list.find((c) => c.sourceId === id);
  if (!found) return `rejected: ${rejected.find((r) => r.id === id)?.reason}`;
  return key === "cents" ? money(found.cents) : found.joined;
};

section("five rows from a customer, day first dates, the job run twice");
table(
  ["what to look at", "quick script", "verified import"],
  [
    ["row count after one run", `${afterOne} of 5, looks fine`, `${loaded.length} loaded + ${rejected.length} rejected`],
    ["rows after the second run", String(quick.length), String(loaded.length)],
    ["money after one run", total(quick.slice(0, 5)), total(loaded)],
    ["ana, amount 1,200.50", field(quick, "ana", "cents"), field(loaded, "ana", "cents")],
    ["ana, joined 03/04/2026", field(quick, "ana", "joined"), field(loaded, "ana", "joined")],
    ["ben, joined 15/04/2026", field(quick, "ben", "joined"), field(loaded, "ben", "joined")],
    ["cy, joined 31/02/2026", field(quick, "cy", "joined"), field(loaded, "cy", "joined")],
    ["di, blank amount", field(quick, "di", "cents"), field(loaded, "di", "cents")],
  ],
);

const check = reconcile(control, loaded, rejected);
result([
  `Against the customer's report of ${money(control.cents)}: ${check.missingRows} rows and ${money(check.missingCents)} unexplained.`,
  "Counting rows proves little. Account for every row and every amount against a total you did not compute.",
]);
