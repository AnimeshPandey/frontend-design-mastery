import { result, section, table } from "../../../lib/demo-format.js";
import { DOCS, PIPELINES, QUESTIONS, bySection, evaluate, fixedSize } from "./retrieval-you-can-measure.js";

section(`MODEL: ${QUESTIONS.length} questions over an invented help centre of ${DOCS.length} pages, keeping the top 3 chunks`);

const scores = PIPELINES.map((p) => ({ name: p.name, ...evaluate(p.chunker, p.ranker) }));

section("[1/3] How each pipeline does");
table(
  ["pipeline", "answers found", "MRR", "words passed to the model"],
  scores.map((s) => [s.name, `${s.found} of ${s.total}`, s.mrr.toFixed(2), s.words]),
);

section("[2/3] Which kind of question each one misses");
const kinds = ["same words", "other words", "exact code"] as const;
table(
  ["pipeline", ...kinds],
  scores.map((s) => [
    s.name,
    ...kinds.map((kind) => {
      const total = QUESTIONS.filter((q) => q.kind === kind).length;
      return `${total - s.missed.filter((q) => q.kind === kind).length} of ${total}`;
    }),
  ]),
);

section("[3/3] One answer cut in two by fixed size chunks");
const fact = "Cancel at least 14 days before the renewal date";
const cut = fixedSize(30)(DOCS).filter((c) => c.text.includes("Cancel at") || c.text.includes("renewal date"));
for (const chunk of cut) console.log(`${chunk.id}: ${chunk.text}`);
console.log(`by section: ${bySection(DOCS).find((c) => c.text.includes(fact))!.text}`);

const [fixed, , , fused] = scores;
result([
  `Fixed size chunks with keyword ranking found ${fixed!.found} of ${fixed!.total} answers.`,
  `Chunks by section with keyword and meaning ranks fused found ${fused!.found} of ${fused!.total}.`,
]);
