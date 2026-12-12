import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DOCS, GROUPS, K, SYNC, USERS, VERIFY, WHERE, answers, corpus, queries, removals, stale, verify, where } from "./permission-aware-retrieval-and-citations.js";

section(`MODEL: an assistant answering over ${DOCS.toLocaleString("en-US")} company documents shared with ${GROUPS - 1} teams or all staff (10%); ${USERS.toLocaleString("en-US")} people in 1-3 teams; each answer uses the top ${K} documents`);

section("[1/3] 2,000 broad questions, each matching 200 documents; most of them belong to teams the asker is not in");
const c = corpus(mulberry32(106));
const ws = WHERE.map((how) => ({ how, ...where(c, queries(mulberry32(1060), c, 2_000), how) }));
table(
  ["where permissions apply", "answers citing a document the asker cannot open", "relevant documents the asker may open, in the top 10", "answers with fewer than 3 documents", "permission checks per question"],
  ws.map((w) => [w.how, `${(w.leaks * 100).toFixed(1)}%`, `${(w.recall * 100).toFixed(1)}%`, `${(w.thin * 100).toFixed(1)}%`, w.how === WHERE[3] ? "none, the index holds the groups" : w.checked]),
);

section("[2/3] Filtering inside the index for a day: 10,000 questions; 150 people leave a team at random times");
const day = queries(mulberry32(1061), c, 10_000);
const rs = removals(mulberry32(1062), c, 150);
const ss = SYNC.map((how) => ({ how, ...stale(c, day, rs, how) }));
table(
  ["how the index learns about changes", "answers citing a document the asker can no longer open, per 10,000", "added time per answer"],
  ss.map((s) => [s.how, s.leaksPer10k.toFixed(0), `${s.extraMs} ms`]),
);

section("[3/3] 2,000 answers with a cited quote per sentence; 24% of citations do not support their sentence, 14% support it but are reformatted or paraphrased");
const as = answers(mulberry32(1063), 2_000);
const vs = VERIFY.map((how) => ({ how, ...verify(as, how) }));
table(
  ["check before showing a citation", "unsupported sentences shown as cited, per 1,000", "supported sentences flagged, per 1,000"],
  vs.map((v) => [v.how, v.missedPer1000.toFixed(1), v.falseAlarmsPer1000.toFixed(1)]),
);

result([
  `with no check, ${(ws[0]!.leaks * 100).toFixed(1)}% of answers cited a document the asker cannot open; dropping those from the top 10 left ${(ws[1]!.recall * 100).toFixed(1)}% of the relevant documents they may open and ${(ws[1]!.thin * 100).toFixed(1)}% of answers with fewer than 3; the top 50 recovered ${(ws[2]!.recall * 100).toFixed(1)}% for 50 checks a question, and filtering inside the index ${(ws[3]!.recall * 100).toFixed(1)}%`,
  `an index synced every 6 hours cited a document the asker had just lost access to in ${ss[0]!.leaksPer10k.toFixed(0)} of 10,000 answers, a change feed in ${ss[1]!.leaksPer10k.toFixed(0)}, and checking the cited documents live in ${ss[2]!.leaksPer10k.toFixed(0)} for ${ss[2]!.extraMs} ms an answer`,
  `trusting citations showed ${vs[0]!.missedPer1000.toFixed(1)} unsupported sentences per 1,000 as cited; checking the quote exactly caught all but ${vs[2]!.missedPer1000.toFixed(1)} but flagged ${vs[2]!.falseAlarmsPer1000.toFixed(1)} supported ones; normalising the quote and checking the sentence's numbers missed ${vs[3]!.missedPer1000.toFixed(1)} and flagged only the ${vs[3]!.falseAlarmsPer1000.toFixed(1)} paraphrased quotes`,
]);
