# ADR 0007: AG-UI as the event protocol between agents and the app

- **Status:** accepted
- **Date:** 2026-12-11
- **Deciders:** web platform team, agent platform team
- **Consulted:** three agent product teams, security, finance

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Three agent teams stream answers into the same copilot panel, each with its own JSON-over-SSE format and its own reducer in the app. The formats disagree on how a run ends, how tool calls are delimited and how state is sent. In the chapter 88 model, a hand-rolled reducer put 41 characters of an answer into a tool bubble, spun forever after an error or a dropped connection, and duplicated 469 characters when history was replayed. One team runs tools as soon as the arguments parse, which in chapter 89 ran 331 of 376 calls with truncated arguments. Another team sends state as positional patches, which put 441 writes on the wrong task while users edited (chapter 91). Finance cannot reconcile token cost across teams, because each reports provider usage as it arrives, which overstated cost by 15.7% (chapter 94).

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (a bespoke stream per team) | none | three reducers to maintain; replay duplicates 469 characters; runs hang after errors | high: every new team adds a fourth format | two-way |
| One in-house event format shared by all teams | medium: design, document and version a protocol ourselves | one reducer; quality depends on how much of the problem space we rediscover | medium: we own every spec question forever | two-way |
| AG-UI over HTTP and SSE, with snapshots for replay | medium: adapters in three agent services, one reducer and a conformance check in the app | all 105 events handled, 0 characters duplicated on replay, tool calls acted on only after TOOL_CALL_END (chapters 88, 89) | low to medium: an open protocol that still changes; we track its versions | two-way, behind an adapter |
| A model vendor's proprietary streaming SDK end to end | low for one team | good for that vendor's models only | high: ties the app to one provider's release cycle | one-way in practice |

## Decision

Adopt AG-UI as the only event protocol between agent services and the app. Agent services emit AG-UI events over SSE; the app keeps one conformant reducer, parses SSE by lines (chapter 87), and reconnects by requesting a messages and state snapshot instead of replaying old events. Tool calls are acted on only after `TOOL_CALL_END`, and frontend tools are answered in the next run (chapter 89). Shared state uses keyed `STATE_DELTA` patches applied atomically, with a snapshot every 25 changes (chapter 91). Token usage follows AG-UI's accounting, so cost is priced by part (chapter 94). Generated UI stays in our component catalog and is not part of this decision (chapter 90). We give up control of the protocol's pace: when AG-UI changes, we adopt the change or pin a version.

## Consequences

- Each agent team writes an adapter from its framework to AG-UI events; the platform team provides a conformance test suite they run in CI.
- The app deletes two of its three reducers; the third is replaced by one that follows the specification's processing model.
- Partner agents reached over A2A and tools reached over MCP are unchanged; they sit behind the agent services (chapter 93).
- The app must handle unknown event types by dropping them with a warning, so agent teams can upgrade before the app does.
- Security review covers the event stream as untrusted input: model text is rendered without raw HTML and tool arguments are checked at their sinks (chapter 92).

## Fitness function

- A conformance test replays recorded runs from every agent service through the app's reducer and fails on any protocol violation.
- A contract test fails if any agent service emits tool arguments after `TOOL_CALL_END` or leaves a run without a terminal event.
- A replay test reconnects in the middle of a run and expects 0 duplicated characters.
- The weekly cost report reconciles AG-UI usage totals against provider invoices within 1%.

## Revisit when

- AG-UI releases a major version that changes the event lifecycle, or stops being maintained.
- We need a transport the protocol does not support, such as bidirectional audio for voice (chapter 95).
- More than half of agent traffic moves to a vendor platform whose own protocol already carries what we need.
