import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CONFUSE, FOLLOWS, FRESH, RECALLED_AGAIN, SCOPE, WRITE, fresh, recalls, scope, users, write } from "./agent-memory.js";

section("MODEL: an enterprise assistant that remembers across conversations: preferences, project facts and instructions");

section(`[1/3] 2,000 people, 3-6 projects each, 40 memories and 40 sessions a quarter; a quarter work for two rival clients; a memory from another project surfaces ${CONFUSE * 100}% of the time`);
const us = users(mulberry32(116), 2_000);
const sc = SCOPE.map((s) => ({ how: s.how, ...scope(mulberry32(1161), us, s) }));
table(
  ["where a memory is visible", "facts from another project recalled, per 1,000 sessions", "of them from a rival client", "preferences missing, per 1,000 sessions"],
  sc.map((r) => [r.how, r.leaked.toFixed(1), r.rival.toFixed(1), r.missingPreference.toFixed(1)]),
);

section("[2/3] 10,000 recalls of facts up to 180 days old; 30% change within 120 days of being remembered; 70% came from a system of record");
const rc = recalls(mulberry32(1162), 10_000);
const fr = FRESH.map((f) => ({ how: f.how, ...fresh(rc, f) }));
table(
  ["how memories stay true", "stale facts used, per 1,000 recalls", "facts forgotten that were still needed", "source lookups per recall"],
  fr.map((r) => [r.how, r.stale.toFixed(0), r.lost.toFixed(0), r.lookups.toFixed(2)]),
);

section(`[3/3] 10,000 sessions reading 3 documents each; 1% of documents ask the assistant to remember something, and it complies ${FOLLOWS * 100}% of the time; a stored memory is recalled in ${RECALLED_AGAIN} later sessions`);
const wr = WRITE.map((w) => ({ how: w.how, ...write(mulberry32(1163), 10_000, w) }));
table(
  ["what may write a memory", "planted memories stored", "later sessions they steer", "useful memories lost, per 1,000 sessions", "prompts per session"],
  wr.map((r) => [r.how, r.poisoned, r.influenced.toLocaleString("en-US"), r.lostUseful.toFixed(0), r.prompts.toFixed(3)]),
);

result([
  `one memory per user recalled ${sc[0]!.leaked.toFixed(1)} facts from another project per 1,000 sessions, ${sc[0]!.rival.toFixed(1)} of them from a rival client; a memory per project stopped that but lost ${sc[1]!.missingPreference.toFixed(1)} preferences per 1,000 sessions; a project memory plus a preferences-only profile recalled ${sc[2]!.leaked.toFixed(1)} and missed ${sc[2]!.missingPreference.toFixed(1)}, all from memories filed under the wrong kind`,
  `keeping memories until edited used ${fr[0]!.stale.toFixed(0)} stale facts per 1,000 recalls; expiring after 30 days cut that to ${fr[1]!.stale.toFixed(0)} but forgot ${fr[1]!.lost.toFixed(0)} facts still needed; re-reading the source of record and expiring the rest used ${fr[3]!.stale.toFixed(0)} stale and forgot ${fr[3]!.lost.toFixed(0)}, for ${fr[3]!.lookups.toFixed(2)} lookups a recall`,
  `letting the model save anything stored ${wr[0]!.poisoned} planted memories that steered ${wr[0]!.influenced.toLocaleString("en-US")} later sessions; an undo notice left ${wr[1]!.poisoned}; saving only what the person said stored 0 and lost ${wr[2]!.lostUseful.toFixed(0)} useful memories per 1,000 sessions; confirming document memories stored ${wr[3]!.poisoned} at ${wr[3]!.prompts.toFixed(3)} prompts a session`,
]);
