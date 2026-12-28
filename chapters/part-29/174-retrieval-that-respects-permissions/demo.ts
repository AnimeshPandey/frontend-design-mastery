import { confirm, createCache, filterAfter, filterFirst, scopeKey, type Doc, type User } from "./retrieval-that-respects-permissions.js";
import { result, section, table } from "../../../lib/demo-format.js";

const doc = (id: string, tenant: string, group: string, x: number, y: number): Doc => ({ id, tenant, groups: [group], vector: [x, y] });
const docs = [
  doc("salaries", "acme", "finance", 1, 0),
  doc("g-holidays", "globex", "staff", 0.99, 0.02),
  doc("g-leave", "globex", "staff", 0.98, 0.05),
  doc("holidays", "acme", "staff", 0.9, 0.1),
  doc("leave", "acme", "staff", 0.5, 0.5),
];
const staff: User = { tenant: "acme", groups: ["staff"] };
const finance: User = { tenant: "acme", groups: ["staff", "finance"] };
const query = [1, 0];
const ids = (hits: Doc[]) => hits.map((d) => d.id).join(", ") || "(nothing)";

const byQuestion = createCache();
const byScope = createCache();
const answer = (user: User) => () => ids(filterFirst(docs, user, query, 1));
byQuestion("pay", answer(finance));
byScope(`${scopeKey(finance)} pay`, answer(finance));

// Since indexing, the staff group lost access to the holiday file at the source.
const source = new Map(docs.map((d) => [d.id, d]));
source.set("holidays", doc("holidays", "acme", "hr", 0.9, 0.1));

const rows: [string, string, string][] = [
  ["rank, then filter, top 3", ids(filterAfter(docs, staff, query, 3)), "MISSES BOTH"],
  ["filter, then rank, top 3", ids(filterFirst(docs, staff, query, 3)), "right"],
  ["cache keyed by question", byQuestion("pay", answer(staff)), "LEAK"],
  ["cache keyed by scope too", byScope(`${scopeKey(staff)} pay`, answer(staff)), "right"],
  ["index copy is stale", ids(filterFirst(docs, staff, query, 3)), "LEAK"],
  ["confirmed at the source", ids(confirm(filterFirst(docs, staff, query, 3), staff, source)), "right"],
];

section("an acme staff member asks about pay and time off");
table(["what the system does", "documents used", "outcome"], rows);
result([
  `${rows.filter((r) => r[2] !== "right").length} of the ${rows.length} ways are wrong: one returns nothing, two hand over what this person may not read.`,
  "The check belongs before ranking, in the cache key, and again before the model sees a document.",
]);
