# Part 2: Network and caching

Chapters 06 to 10, 166 and 168. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 06 | [06 · HTTP Cache Headers](06-http-cache-headers/) | t=30s → HIT (network 0); t=90s → REVALIDATE (validate with ETag). |
| 07 | [07 · Request Waterfalls](07-request-waterfalls/) | sequential 600 ms; parallel 200 ms; DAG 400 ms. |
| 08 | [08 · Abort, Races & Stale](08-abort-races-and-stale/) | view="ab"; aborted 1; inFlight after abort=0. |
| 09 | [09 · Normalized Cache](09-normalized-cache/) | 1 updateEntity → feed/leaderboard/dms all show "Ada Lovelace". |
| 10 | [10 · Optimistic UI](10-optimistic-ui/) | optimistic paint 0 ms / confirm 200 ms; pessimistic paint 200 ms. |
| 166 | [166 · Resumable Uploads](166-resumable-uploads/) | the drops cost one request 2.00 times the file and parts 1.10 times. |
| 168 | [168 · Database Upgrades With Tabs Open](168-database-upgrades-with-tabs-open/) | the old tab left the new one with "blocked" and the third with "nothing". |
