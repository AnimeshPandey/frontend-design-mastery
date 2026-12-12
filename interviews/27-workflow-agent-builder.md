# Interview 27 · Design a visual workflow and agent builder

> 45-minute frontend system design mock. Level: L6. Chapters: 88, 89, 92, 98, 103.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Who builds, node types and who defines them, workflow size, AI steps, approvals, run history |
| Estimate | 5 | Nodes per workflow, node types in the catalogue, runs per day, events per run, sample-data size |
| API and client model | 5 | Node-type catalogue, workflow, validation, run and approval endpoints; client graph state |
| Component tree | 10 | Canvas, palette, node inspector, validator, run panel, approval inbox |
| Deep dives | 15 | Canvas rendering, typed ports and validation, node config from metadata, live runs, tool approvals, agent output safety |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. Who builds workflows? → Operations and support teams with little programming experience, plus developers for complex ones.
2. What node types exist? → About 500: triggers, integrations, transforms, branches, human approvals and AI agent steps.
3. Who defines node types? → The platform team and partners, who publish new types and versions every week without a client release.
4. How large do workflows get? → Most have under 50 nodes; the largest customers have 2,000.
5. What does an AI agent step do? → It calls a model with tools (search, send email, update records) and streams its progress.
6. Which actions need approval? → Anything irreversible or external: sending messages, payments, deleting records.
7. How do people debug? → They run a workflow with test data, watch each node's status live, and inspect each node's input and output.
8. Is it collaborative? → Several people may edit one workflow; versions are published and can be rolled back.
9. Where do runs happen? → On the server; the builder shows live runs and history for 30 days.
10. Which devices? → Desktop only for building; approvals also on mobile.

## Client-cost estimate

- **Canvas:** 2,000 nodes and about 2,500 edges; at 40 µs per node and 15 µs per edge, re-rendering everything is over 100 ms a frame, so dragging must touch only what moved.
- **Catalogue:** 500 node types with config schemas; loaded by category and cached by version.
- **Runs:** an agent step emits hundreds of events; a live run of a large workflow streams thousands.
- **Sample data:** each node keeps the last run's output, often tens of kilobytes; the inspector shows it, and the validator reads its shape.
- **Approvals:** a busy team gets hundreds of approval requests a day; each must show exactly what will happen.

## API and client model

- `GET /node-types?category=…&since=…` returns node-type definitions: ports with types, config fields with widgets and rules, and a version.
- `GET /workflows/{id}` returns the graph and its version; `PUT /workflows/{id}` saves with that version and rejects a stale one.
- `POST /workflows/{id}/validate` runs the same checks as the client and the checks only the server can do, such as credentials.
- `POST /workflows/{id}/runs` starts a run; `GET /runs/{runId}/events` streams its AG-UI events, replayable from any point.
- `POST /runs/{runId}/approvals/{toolCallId}` approves or rejects a tool call with a note.
- Client state: the graph (nodes by id, edges, positions), node-type definitions by version, validation results, the selected node, sample data per node, and the open run's events.

## Component tree

```text
BuilderShell (workflow version, collaborators, save state)
  Palette (node types by category, search)
  Canvas (memoized nodes and edges, only visible ones mounted, simple shapes when zoomed out)
    NodeView (ports with types, status badge during a run)
    EdgeView (marked invalid when types do not match)
  LayoutTools (tidy up, align, auto-place new nodes)
  NodeInspector (config form built from the node type's metadata; sample input and output)
  Validator (port types, cycles, required inputs; runs on every connection and before a run)
  RunPanel (AG-UI reducer; per-node status; agent step transcript)
  ApprovalInbox (pending tool calls with full arguments; approve, edit, reject)
  VersionHistory (publish, compare, roll back)
```

## Deep dives

- [103 node graph editors and workflow builders](../chapters/part-21/103-node-graph-editors-and-workflow-builders/): re-rendering every node and edge cost 118.2 ms per drag frame, memoized nodes 4.63 ms and mounting only visible elements 0.21 ms, while zooming out to fit took 15.6 ms only when nodes were drawn as simple shapes; type checks when connecting caught 879 of 1567 mistakes, adding cycle checks 1194 and typing any ports from sample data 1493; auto-layout after every change moved other nodes in 62.0 of 80 edits. So the canvas memoizes, culls and simplifies, connections are validated as they are made, and layout runs only when someone presses tidy up.
- [98 metadata-driven applications](../chapters/part-21/98-metadata-driven-applications/): failing on an unknown field type broke 389 of 2000 screens while negotiating capabilities broke nothing, and a dependency graph evaluated 4.7 rules per keystroke instead of 1207. So node config forms are built from the node type's schema, unknown widgets fall back to read-only, and field rules run from a dependency graph.
- [88 AG-UI event protocol](../chapters/part-20/88-ag-ui-event-protocol/): a hand-rolled reducer put 41 characters of the answer into the tool bubble and spun forever after RUN_ERROR, while the AG-UI reducer got all 105 events right, and snapshots duplicated 0 characters when sent twice. So the run panel replays and follows runs with a conformant AG-UI reducer and reconnects from a snapshot.
- [89 tool calls and human in the loop](../chapters/part-20/89-tool-calls-and-human-in-the-loop/): acting once the required fields parse ran 331 of 376 calls with truncated arguments, including 73 of 91 irreversible ones, while acting on TOOL_CALL_END ran none; asking only for irreversible calls showed 91 prompts instead of 376. So approvals appear only after a call's arguments are complete, and only for irreversible or external actions.
- [92 agent UI security and evals](../chapters/part-20/92-agent-ui-security-and-evals/): rendering model markdown as-is leaked 20 times with no click at all, and checking where a tool argument came from stopped every leaking email. So agent output renders through an allowlist, and tool arguments that came from untrusted content need approval.

## Accessibility and security

The canvas has a keyboard mode: move between nodes along edges, connect ports from a menu, and open the inspector with Enter. Every node and edge is also listed in an outline view that screen readers can use, and run status is announced per node only when it fails. Node types from partners run their config logic in a sandbox and cannot read other nodes' credentials. Credentials are referenced by id and never sent to the client. Agent output renders through an allowlist, and an approval shows the full arguments, the tool and where each argument came from.

## Wrap

Keep the canvas fast with memoized nodes, culling and simpler shapes when zoomed out; validate port types and cycles when connecting and again before a run; build node configuration from versioned metadata with read-only fallbacks; follow runs with a conformant AG-UI reducer; ask for approval only on complete, irreversible calls; and render agent output safely. Watch drag frame time on the largest workflows, validation errors reaching runs, unknown node types per client version, approval latency, and runs blocked by safety checks.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds a canvas that stays smooth at 2,000 nodes with memoization, culling and level of detail.
- **Senior:** Validates connections by port type and cycles, and explains what reaches a run anyway.
- **Senior:** Follows a live run with a conformant event reducer and shows per-node status.
- **Staff:** Designs the node-type contract: ports, config schemas, versions, capability negotiation and partner review.
- **Staff:** Defines the approval model: which tools need it, what the approver sees, and how decisions are audited.
- **Staff:** Plans versioning of workflows: drafts, published versions, rollbacks, and runs pinned to a version.
- **Principal:** Decides how much of the platform is open to partners, and what they may run in the builder and on the server.
- **Principal:** Sets the safety policy for agent steps: allowed tools, data that may leave, evaluation before rollout.
- **Principal:** Chooses whether to adopt an open graph-editor library and an agent protocol, or own them, and plans for both changing.

## Red flags

- One state object for the whole graph that every node reads
- Port types that are all `any`, with mistakes found only at run time
- Auto-layout after every edit
- Config forms hand-written per node type
- Acting on a tool call before its arguments are complete
- Agent output rendered as HTML

## Follow-ups

1. How would two people edit the same workflow at once?
2. How do you show a run of a workflow version that has since changed?
3. What happens to running workflows when a node type gets a breaking new version?
4. How would an agent build or edit a workflow for the user?
5. How do you let builders test a node without calling the real external system?
6. What would you cut to ship a first version in one quarter?
