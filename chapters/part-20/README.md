# Part 20: Agentic AI interfaces

Chapters 87 to 95. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 87 | [87 · Streaming LLM Output](87-streaming-llm-output/) | splitting reads on blank lines loses 180 of 817 events; a render per token keeps a low-end main thread busy for 7,593 ms of a 9.4 s stream, one render per frame and parsing the open block 1,435 ms. |
| 88 | [88 · The AG-UI Event Protocol](88-ag-ui-event-protocol/) | a hand-rolled reducer misplaces 41 characters and hangs after RUN_ERROR; the AG-UI reducer handles all 105 events, and snapshots replay with 0 duplicated characters against 469. |
| 89 | [89 · Tool Calls and Human in the Loop](89-tool-calls-and-human-in-the-loop/) | acting before TOOL_CALL_END runs 331 of 376 calls with truncated arguments; asking only for irreversible calls shows 91 prompts instead of 376. |
| 90 | [90 · Generative UI](90-generative-ui/) | innerHTML runs attacker code in 16 of 400 replies; a component catalog with a props schema runs none, and per-node fallback shows all 400. |
| 91 | [91 · Shared Agent State](91-shared-agent-state/) | positional patches put 441 writes on the wrong task while the user edits; keyed state cuts rejections to 86, and a non-atomic applier moves $540 of budget. |
| 92 | [92 · Agent UI Security and Evals](92-agent-ui-security-and-evals/) | rendering model markdown as-is leaks 20 times with no click; checking only the recipient stops every leaking email and blocks 0 legitimate ones. |
| 93 | [93 · Agent Protocol Landscape](93-agent-protocol-landscape/) | assuming the newest version fails silently for 576 of 1,000 pairs; checking only the origin lets 261 bad iframe messages through, source and contract checks 0. |
| 94 | [94 · Agent Observability and Cost](94-agent-observability-and-cost/) | adding provider token counts as reported overstates cost by 15.7%; reserving each call's worst case leaves 0 users over budget against 83. |
| 95 | [95 · Voice and Realtime Agents](95-voice-and-realtime-agents/) | playing on arrival glitches 64.8 times a minute, an adaptive buffer 4.7 at 132 ms; ducking then stopping handles all 316 interruptions with 0 false stops. |
