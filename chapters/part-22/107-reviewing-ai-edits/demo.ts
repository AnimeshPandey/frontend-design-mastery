import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { APPLY, FORMATS, REVIEW, SPECULATIVE, SPEED, aiEdits, applying, changes, format, review } from "./reviewing-ai-edits.js";

section(`MODEL: an editor where a model edits files of 120-600 lines in 1-6 hunks; it writes ${SPEED} tokens a second, and the person keeps typing while it does`);

section("[1/3] 1,000 AI edits that take 4-40 seconds to generate; the person makes an edit every 3-12 seconds, 30% of them near a hunk");
const es = aiEdits(mulberry32(107), 1_000);
const ap = APPLY.map((how) => ({ how, ...applying(es, how) }));
table(
  ["how the edit is applied", "the person's edits lost", "hunks applied to the wrong lines", "hunks that failed to apply", "conflicts shown to the person"],
  ap.map((a) => [a.how, `${a.lost} of ${a.userEdits}`, a.wrong, a.failed, a.conflicts]),
);

section(`[2/3] How the model writes the same 1,000 edits; speculative edits verify unchanged text ${SPECULATIVE}x faster than writing it`);
const fs = FORMATS.map((f) => ({ how: f.how, ...format(mulberry32(1071), es, f) }));
table(
  ["what the model writes", "tokens per edit", "seconds per edit", "edits that needed a retry", "edits that dropped code silently"],
  fs.map((f) => [f.how, Math.round(f.tokens), f.seconds.toFixed(1), `${(f.retries * 100).toFixed(1)}%`, `${(f.elided * 100).toFixed(1)}%`]),
);

section("[3/3] Reviewing 1,000 changes of 1-12 hunks; 15% of hunks are not what the person wanted");
const cs = changes(mulberry32(1072), 1_000);
const rv = REVIEW.map((how) => ({ how, ...review(mulberry32(1073), cs, how) }));
table(
  ["how the person reviews", "unwanted hunks kept, per 1,000", "wanted hunks thrown away, per 1,000", "seconds per change"],
  rv.map((r) => [r.how, r.shippedPer1000.toFixed(1), r.discardedPer1000.toFixed(1), r.seconds.toFixed(1)]),
);

result([
  `replacing the whole file lost all ${ap[0]!.lost} edits the person made while the model wrote; patching by line number put ${ap[1]!.wrong} of ${ap[1]!.hunks} hunks on the wrong lines; searching for each hunk's text failed ${ap[2]!.failed} times; a three-way merge from the version the model read lost nothing and showed ${ap[3]!.conflicts} conflicts`,
  `rewriting the whole file took ${fs[0]!.seconds.toFixed(1)} s an edit, ${fs[1]!.seconds.toFixed(1)} s with speculative edits; search and replace blocks took ${fs[2]!.seconds.toFixed(1)} s with ${(fs[2]!.retries * 100).toFixed(1)}% retried, and diffs with line numbers ${(fs[3]!.retries * 100).toFixed(1)}%`,
  `accepting or rejecting whole changes kept ${rv[0]!.shippedPer1000.toFixed(1)} unwanted hunks per 1,000 and threw away ${rv[0]!.discardedPer1000.toFixed(1)} wanted ones; reviewing hunk by hunk kept ${rv[1]!.shippedPer1000.toFixed(1)} and threw away ${rv[1]!.discardedPer1000.toFixed(1)}, for ${rv[1]!.seconds.toFixed(1)} s a change instead of ${rv[0]!.seconds.toFixed(1)} s`,
]);
