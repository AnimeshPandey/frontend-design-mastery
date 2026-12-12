# Interview 24 · Design a console for operating many AI agents

> 45-minute frontend system design mock. Level: L6. Chapters: 88, 91, 92, 93, 94.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Who operates the agents, which protocols they speak, how many run at once, what operators may change |
| Estimate | 5 | Concurrent runs, events per second into the console, trace sizes, token spend per day, budget limits |
| API and client model | 5 | Run list, live event feed, trace, usage and control endpoints; what the console keeps in memory |
| Component tree | 10 | Fleet view, run detail with span tree, cost panel, embedded tool views, controls |
| Deep dives | 15 | Event protocol and replay, protocol negotiation, iframe trust, span trees and cost, budget guards, evals |
| Wrap | 5 | Rollout to teams, alerts, who is paged, what is out of scope |

## Clarifying questions

1. Who uses the console? → An operations team of about 40 people, plus the 12 teams that build agents and debug their own runs.
2. What kinds of agents run? → Support agents, research agents that delegate to subagents, and partner agents reached over A2A.
3. Which protocols do they speak? → Agents stream AG-UI to apps; they call tools over MCP; some tools return MCP App views; partner agents are reached over A2A.
4. How many runs at once? → About 3,000 concurrent runs at peak, 1.5 million runs a day.
5. What should operators see? → Live status, where time and money go per run, failures, stuck loops, and the same views the end user saw.
6. What can operators do? → Pause or cancel a run, answer an interrupt on a user's behalf with an audit note, and change budgets per agent and per customer.
7. Which providers and models? → Three model providers, several models each, with different ways of reporting token usage.
8. How long are traces kept? → 30 days in full, a year of aggregates; customer content is redacted for most operators.
9. Are there budgets? → Yes: a daily budget per customer and a per-run cap; finance wants cost by agent, customer and model.
10. Who builds the console, and who builds the agents? → A platform team builds the console; agent teams ship independently and upgrade their protocol versions on their own schedule.

## Client-cost estimate

- **Event volume:** 3,000 concurrent runs at about 30 events a second is 90,000 events a second fleet-wide; the console must aggregate on the server and subscribe to detail only for runs an operator opens.
- **Fleet view:** 3,000 rows updating every second; virtualized, with updates batched to one render per frame.
- **Run detail:** a long research run has about 20,000 events and 2,000 spans; the span tree is built once and updated incrementally.
- **Cost:** about $40,000 a day across providers; a counting error of a few percent is a four-figure daily difference in what finance reports.
- **Embedded views:** a run detail may show several MCP App views at once, each in its own sandboxed iframe.

## API and client model

- `GET /console/runs?status=running&agent=…` returns a page of run summaries; `GET /console/runs/stream` sends summary changes as server-sent events, batched each second.
- `GET /console/runs/{runId}/events?after=…` returns a run's stored AG-UI events for replay; live runs continue over `GET /console/runs/{runId}/live`.
- `GET /console/runs/{runId}/trace` returns the span tree with time split across concurrent work, and `GET /console/usage?groupBy=agent,customer,model` returns token usage and cost in one accounting.
- `POST /console/runs/{runId}/cancel` and `POST /console/runs/{runId}/resume` cancel a run or resume an interrupt with an operator's answer and an audit note.
- `PUT /console/budgets/{customerId}` sets a daily budget, enforced by the agents' runtime and shown in the console.
- Client state: run summaries by id, the open run's events and span tree, usage aggregates, embedded view sessions, and the operator's permissions.

## Component tree

```text
ConsoleShell (auth, permissions, redaction mode)
  FleetView (virtualized run table: status, agent, customer, duration, spend, alerts)
  RunDetail
    Timeline (span tree: run, steps, subagents, model calls, tool calls; time split across concurrent work)
    Transcript (the AG-UI reducer replaying stored events, read-only)
    StatePanel (state snapshots and deltas over time, diff view)
    UsagePanel (tokens and cost per model, parts priced separately)
    EmbeddedView (MCP App views in sandboxed iframes with a validated message channel)
    Controls (cancel, resume interrupt, change budget; each audited)
  CostExplorer (usage by agent, customer and model; budget overruns)
  ProtocolHealth (versions in use per agent, negotiation failures, fallbacks)
```

## Deep dives

- [88 AG-UI event protocol](../chapters/part-20/88-ag-ui-event-protocol/): a hand-rolled reducer spun forever after RUN_ERROR and misplaced 41 characters, while the AG-UI reducer handled all 105 events and replaying with snapshots duplicated 0 characters, so the console replays stored runs with the same conformant reducer the apps use and flags runs that break the protocol.
- [93 agent protocol landscape](../chapters/part-20/93-agent-protocol-landscape/): assuming every peer supports the newest version failed silently for 576 of 1,000 pairs while negotiating failed clearly for 124, and checking only the origin let 261 bad iframe messages through against 0 with source and contract checks, so the console shows each agent's negotiated versions and embeds MCP App views behind source-window and contract checks.
- [94 agent observability and cost](../chapters/part-20/94-agent-observability-and-cost/): adding provider token counts as reported overstated cost by 15.7%, adding span durations claimed more time than runs took while splitting concurrent time accounted for exactly 100%, and reserving each call's worst case left 0 users over budget against 83 with a check before each run, so usage is translated into one accounting, timelines split concurrent time, and the runtime reserves before each call.
- [91 shared agent state](../chapters/part-20/91-shared-agent-state/): snapshots after every change sent 1,207,207 bytes against 27,462 for deltas, and a snapshot every 25 changes cost 77,185 while bounding how long a client stays wrong, so the state panel stores deltas with periodic snapshots and can rebuild any point in a run.
- [92 agent UI security and evals](../chapters/part-20/92-agent-ui-security-and-evals/): one sample per case gave overlapping intervals, while 20 samples separated the two versions, so the console's eval view shows attack success with intervals and blocks a rollout only when the intervals separate.

## Accessibility and security

The fleet table is a grid with sortable column headers and keyboard row navigation; live updates are announced only for alerts the operator subscribed to. Colour is never the only status signal. Customer content is redacted unless the operator has the right role, and every view of unredacted content is logged. Operator actions (cancel, resume, budget change) need a reason and are audited with the run id. Embedded MCP App views run in a sandbox on a separate origin; the console checks each message's source window and validates it against the JSON-RPC contract before acting. The console never renders model output as HTML.

## Wrap

Aggregate on the server and stream summaries; replay runs with the same AG-UI reducer the apps use. Show each agent's negotiated protocol versions and fallbacks, and embed tool views behind strict message checks. Build timelines that split concurrent time, translate token usage into one accounting before pricing it, and enforce budgets by reserving before each call. Watch stuck and looping runs, budget overruns, negotiation failures, conformance violations per agent, the 95th-percentile run time by span label, and eval intervals per model version.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds a virtualized fleet view that stays responsive with thousands of live rows and batched updates.
- **Senior:** Replays a run from stored events with a conformant reducer and builds its span tree for the timeline.
- **Senior:** Embeds tool views in sandboxed iframes and validates every message before acting on it.
- **Staff:** Defines the contracts agent teams must meet: protocol versions, event conformance, usage accounting and trace attributes, checked in CI.
- **Staff:** Designs cost reporting that finance can trust: one accounting, parts priced separately, absent counts shown as unknown.
- **Staff:** Plans operator controls with permissions, audit and redaction, and the alerts that page the owning agent team.
- **Principal:** Decides what the platform owns (protocols, budgets, evals) and what each agent team owns, and how disputes are settled.
- **Principal:** Chooses which open protocols to standardize on and how to keep up as they change, with a version support window.
- **Principal:** Sets spending policy and the trade-off between cost, latency and quality per customer tier.

## Red flags

- Streaming every event of every run to every open console
- A different, hand-written reducer in the console than in the apps
- Summing whatever token fields each provider returns
- Latency charts that add up nested span durations
- A `message` listener that checks only `event.origin`
- Comparing model versions on single runs without intervals

## Follow-ups

1. How would the console show a run that delegates to a partner agent over A2A?
2. How do you keep the console usable when one agent emits 10 times the normal event rate?
3. What changes when an agent team upgrades to a protocol version the console does not know yet?
4. How would you let an operator compare two runs of the same task side by side?
5. How do you handle a customer asking to delete their data from traces?
6. What would you build first if you had one engineer for one quarter?
