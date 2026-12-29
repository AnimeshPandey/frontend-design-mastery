# Part 29: AI agents on the server

From chapter 158. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The models are scripts, so every run is repeatable and no API is called. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 158 | [158 · The Agent Loop On A Server](158-agent-loop-on-a-server/) | a plain loop answers 870 of 963 people and leaves 31 runs that never end; with guards it answers 932 for 88% fewer input tokens. |
| 159 | [159 · Retrieval You Can Measure](159-retrieval-you-can-measure/) | 30 word chunks with keyword ranking find 9 of 14 answers; sections ranked two ways and fused find 14. |
| 160 | [160 · The Agent Stream From The Server](160-the-agent-stream-from-the-server/) | the screen reads 13 events over 2 connections and the tool runs once. |
| 161 | [161 · An MCP Server That Checks Authorization](161-mcp-server-authorization/) | of 7 requests to an MCP server, 2 run a tool and 5 are refused. |
| 162 | [162 · Durable Agent Runs](162-durable-agent-runs/) | a run restarted after a redeploy sends 2 refund requests and 1 refund of 40 is paid. |
| 165 | [165 · Webhooks That Arrive Twice](165-webhooks-that-arrive-twice/) | a handler that trusts every call sends 217 parcels for 190 paid orders; checking, recording and ordering sends none twice. |
| 167 | [167 · Authorization on Every Object](167-authorization-on-every-object/) | an API that stops at signed in lets 96 calls change another organisation; loading every object through one policy lets none. |
| 169 | [169 · Token Budget That Holds](169-token-budget-that-holds/) | check then record bills 175333 tokens against a limit of 100000; holding the worst case bills 98731 |
| 171 | [171 · Outbound Requests Without SSRF](171-outbound-requests-without-ssrf/) | the word list lets 4 of five attacks through, resolving first lets 2, checking every hop lets 0 |
| 172 | [172 · Outbox That Survives A Crash](172-outbox-that-survives-a-crash/) | two writes to two systems disagree after a crash; with an outbox the event is sent twice and applied once |
| 174 | [174 · Retrieval That Respects Permissions](174-retrieval-that-respects-permissions/) | filtering after the search returns nothing, a shared cache and a stale copy leak; filter first, key by scope, confirm |
| 175 | [175 · Cursor Pagination That Holds](175-cursor-pagination-that-holds/) | offset paging repeats and skips when data changes, a time cursor drops ties; a cursor on time and id holds |
| 177 | [177 · An Approval That Still Means Yes](177-approval-that-still-means-yes/) | a design round: a yes flag pays the wrong amount, pays twice and never expires; an approval bound to one exact action holds |
| 178 | [178 · A Migration You Can Prove](178-migration-you-can-prove/) | a quick import loses money, moves dates and doubles on rerun; strict parsing, keyed writes and reconciliation account for every row |
| 179 | [179 · A Lease That Fences](179-lease-that-fences/) | a design round: a paused worker overwrites newer work, even when it asks whether it still holds the lock; fencing and compare and set hold |
| 180 | [180 · A Cache That Stays Honest](180-cache-that-stays-honest/) | a design round: a hot key sends a hundred reads to the database, and sharing one load can then serve the old price; generations fix both |
| 181 | [181 · One Limit Across Many Servers](181-one-limit-many-servers/) | a design round: counting in each server or reading before writing lets eight times the limit through; five limiters compared at a window edge |
| 185 | [185 · A Deploy That Drains](185-a-deploy-that-drains/) | a design round: a release cuts and refuses requests, and closing the server alone is not enough; listening past the routing lag, ending each connection and handing over streams loses none |
| 186 | [186 · An Extraction That Knows When to Ask](186-extraction-that-knows-when-to-ask/) | a design round: every reply is valid JSON and many rows are wrong; arithmetic and the customer's records catch most for free, a second read covers the rest, and a sample gives the bound to quote |
| 187 | [187 · A Read That Sees Your Write](187-a-read-that-sees-your-write/) | a design round: a saved setting comes back old and the next save loses it; pinning, a commit position in the request, waiting on the replica, and why the position needs a timeline after a failover |
