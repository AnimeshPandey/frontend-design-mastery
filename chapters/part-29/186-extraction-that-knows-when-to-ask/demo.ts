import { result, section } from "../../../lib/demo-format.js";
import { POLICIES, audit, differences, documents, run } from "./extraction-that-knows-when-to-ask.js";

const docs = documents();

section("2,000 invoices, every reply valid JSON");
result([
  "checks                       posted  wrong  to a person  model calls",
  ...POLICIES.map(([name, checks]) => {
    const { accepted, wrong, review, reads } = run(docs, checks);
    return `${name.padEnd(28)}${String(accepted.length).padStart(7)}${String(wrong.length).padStart(7)}${String(review).padStart(13)}${String(reads).padStart(13)}`;
  }),
]);

const [, best] = POLICIES.at(-1)!;
const left = run(docs, best).wrong;
const fields = new Map<string, number>();
for (const { doc, row } of left) {
  const key = differences(row, doc.truth).join(" and ");
  fields.set(key, (fields.get(key) ?? 0) + 1);
}
section("What still gets through every check");
result([...fields].sort((a, b) => b[1] - a[1]).map(([field, count]) => `${String(count).padStart(3)} wrong in ${field}`));

section("What a reviewer can claim from a sample");
result(
  [20, 10, 2].map((every) => {
    const { sampled, errors, bound } = audit(docs, best, every);
    return `1 row in ${String(every).padStart(2)}: ${errors} wrong in ${String(sampled).padStart(3)} read, so the error rate is under ${(bound * 100).toFixed(1)}%`;
  }),
);
