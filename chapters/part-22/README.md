# Part 22: AI product engineering

Chapters 105 to 113. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 105 | [105 · Context Engineering and Prompt Caching](105-context-engineering-and-prompt-caching/) | the time at the top of the system prompt reads nothing from the cache and costs $1038 per 1,000 conversations; a stable prefix reads 75.4% at $318, and summaries answer 86.4% at $118 per 1,000 questions instead of $548. |
| 106 | [106 · Permission-Aware Retrieval and Citations](106-permission-aware-retrieval-and-citations/) | with no check 100.0% of answers cite a document the asker cannot open; filtering inside the index keeps 100.0% of the relevant ones against 20.0%, and a change feed cites a revoked document in 1 of 10,000 answers against 85. |
| 107 | [107 · Reviewing AI Edits](107-reviewing-ai-edits/) | replacing the whole file loses all 2635 edits made while the model wrote; a three-way merge from the version the model read loses none, and hunk-by-hunk review keeps 12.7 unwanted hunks per 1,000 instead of 115.2. |
| 108 | [108 · Apps That Agents Can Use](108-apps-that-agents-can-use/) | accessibility-tree agents finish 70.1% of tasks when 15% of controls have no name and 99.6% when all do; declared tools finish 100.0% in 6.3 s against 66.9 s, and signing method and path lets in 0 replays. |
| 109 | [109 · Delegated Authority for Agents](109-delegated-authority-for-agents/) | the user's own token runs 380 of 788 injected actions; an exchanged task token runs 81, and binding it to the agent's key makes a leaked token worth 0 API-minutes instead of 1,920. |
| 110 | [110 · Background Agents and Durable Runs](110-background-agents-and-durable-runs/) | keeping runs in memory leaves 150 per 1,000 half done; retrying from the start redoes 835 side effects per 1,000 runs and idempotency keys 0; parking runs loses none of 290 waits against 162. |
| 111 | [111 · The Model Gateway](111-the-model-gateway/) | without per-tenant limits 286 of 4679 requests from other tenants are refused, with token buckets 0; falling back fails 4 requests against 529, and flushing each event shows the first token after 0.94 s against 5.47 s. |
| 112 | [112 · Models in the Browser](112-models-in-the-browser/) | the built-in model alone reaches 29.9% of people; adding a cloud path where it is missing reaches 100.0% at 1.5 s and cuts cloud cost from $27.01 to $22.20, while downloading on page load wastes 780.1 GB per 1,000 sessions. |
| 113 | [113 · Releasing Prompt and Model Changes](113-releasing-prompt-and-model-changes/) | looking at 10 examples ships 163 of 280 harmful changes and 400 ship 22; a generic judge agrees 84.8% with a kappa of 0.37; a canary watching each slice hits 1,710 sessions against 221,640. |
