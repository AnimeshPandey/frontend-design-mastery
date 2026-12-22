# Part 21: Enterprise application architecture

Chapters 100 to 99. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 96 | [96 · Authorization in the UI](96-authorization-in-the-ui/) | bundled roles guess 80.2 of 200 buttons wrong per screen; one batched check takes 86 ms against 2789 ms, and a consistency token leaks 0 of 400 revocations against 37 on any replica. |
| 97 | [97 · Multi-Tenant SaaS Front Ends](97-multi-tenant-saas-frontends/) | a tenant cookie with cache keys that leave the tenant out shows another tenant's rows in 9231 of 28062 renders; the tenant in the URL and every key shows none, and a theme inlined at the edge removes 1467 ms of the default brand. |
| 98 | [98 · Metadata-Driven Applications](98-metadata-driven-applications/) | failing on an unknown field type breaks 389 of 2000 screens and skipping it wipes 1367 values; negotiating capabilities breaks none, and a dependency graph evaluates 4.7 rules a keystroke instead of 1207. |
| 99 | [99 · Sync Engines and Client Databases](99-sync-engines-and-client-databases/) | downloading the whole workspace first shows the first screen after 8.1 s, the first view first 0.17 s; rebasing pending edits makes none vanish, against 311 renders when rows are replaced. |
| 100 | [100 · Many Tabs, One User](100-cross-tab-coordination/) | 8 uncoordinated tabs open 8 streams and sign the person out 1291 times in 30 days; a leader tab uses 1 and refreshing under a lock never signs out; stealing a frozen leader's lock recovers in 6.3 s instead of 27.9 min. |
| 101 | [101 · Formula Engines and Incremental Recalculation](101-formula-engines-and-incremental-recalculation/) | recalculating all 80000 formulas costs 400 ms per edit; dirty cells in topological order evaluate 1690 on average, and in the order found leave 1179.6 cells wrong; a calculation worker keeps input free. |
| 102 | [102 · Dashboard Query Orchestration](102-dashboard-query-orchestration/) | merging queries cuts 24 requests to 17 and visible widgets first brings them to 1.52 s from 2.91 s; a million rows decode in 22 ms as Arrow against 350 ms as JSON. |
| 103 | [103 · Node Graph Editors and Workflow Builders](103-node-graph-editors-and-workflow-builders/) | re-rendering every node costs 118.2 ms a drag frame, memoized nodes 4.63 ms and visible-only 0.21 ms; checks when connecting catch 1493 of 1567 mistakes; auto-layout after each change moves other nodes in 62.0 of 80 edits. |
| 104 | [104 · Desktop Shells and Long-Lived Clients](104-desktop-shells-and-long-lived-clients/) | exposing ipcRenderer lets an injected script reach 200 of 200 goals, validated narrow handlers 0; installing on restart leaves clients 12 releases behind, and blocking versions over 2 behind cuts the support window to 3. |
