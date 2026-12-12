import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { createQueryClient, runCache, SCREENS, script } from "./query-cache-and-invalidation.js";

const MUTATIONS = 20;
const mutations = script(mulberry32(42), MUTATIONS);
const none = runCache(mutations, "none");
const tags = runCache(mutations, "tags");
const all = runCache(mutations, "everything");

const MOUNTS = 8;
const client = createQueryClient((key) => Promise.resolve({ key }));
await Promise.all(Array.from({ length: MOUNTS }, () => client.query("todos:p1")));
const deduped = client.requests();

section(`MODEL: ${SCREENS.length} mounted screens over one todo API, ${MUTATIONS} seeded mutations`);
section("[1/3] Invalidation strategies");
table(
  ["strategy", "refetches", "stale reads", "stale screens at end"],
  [
    ["no invalidation", none.refetches, none.staleReads, `${none.staleAtEnd.length} of ${SCREENS.length}`],
    ["tag invalidation", tags.refetches, tags.staleReads, `${tags.staleAtEnd.length} of ${SCREENS.length}`],
    ["invalidate everything", all.refetches, all.staleReads, `${all.staleAtEnd.length} of ${SCREENS.length}`],
  ],
);
section(`  Still wrong without invalidation: ${none.staleAtEnd.join(", ")}.`);
section("[2/3] Eight components mount the same query at once");
table(["client", "requests"], [["no dedup", MOUNTS], ["in-flight dedup", deduped]]);
section("[3/3] What the numbers mean");
section("  Tags refetch what a mutation touched; everything else is either stale or a refetch storm.");
result([
  `no invalidation: stale on ${none.staleAtEnd.length} of ${SCREENS.length} screens; tags: 0 stale with ${tags.refetches} refetches; everything: ${all.refetches} refetches.`,
  `${MOUNTS} simultaneous mounts of one query: ${deduped} request with in-flight dedup.`,
]);
