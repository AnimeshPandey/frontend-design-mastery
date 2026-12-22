# Part 23: Agents in the enterprise

Chapters 114 to 119. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 114 | [114 · Agent Payments and Mandates](114-agent-payments-and-mandates/) | a stored card charges 1751 wrong purchases per 10,000 and an open mandate 746; approval only on exceptions lets 182 through at 0.35 prompts; only a single-use mandate checked by the processor takes duplicate charges from 516 to 0. |
| 115 | [115 · Recognizing Agent Traffic](115-recognizing-agent-traffic/) | trusting the User-Agent string treats 8,434 bot requests as agents; signatures let none through, and re-fetching the key directory on an unknown keyid misses 0 agent requests after rotations instead of 242. |
| 116 | [116 · Agent Memory](116-agent-memory/) | one memory per user recalls 211.3 facts from another project per 1,000 conversations, a project memory plus a preferences profile 10.9; letting the model save anything stores 221 planted memories that steer 2,652 later conversations. |
| 117 | [117 · Running Generated Code Safely](117-running-generated-code-safely/) | a frame with allow-scripts and allow-same-origin stops none of 229 malicious apps; a separate site with CSP leaves 30, all by self-navigation; a worker with a 2 s limit stops all 353 runaway apps with no freeze. |
| 118 | [118 · AI Disclosure and Content Provenance](118-ai-disclosure-and-content-provenance/) | a label in the product reaches 39% of where generated images go, a manifest the CDN drops 0%, a kept manifest 57% and a manifest plus watermark 96%; showing missing credentials as unknown stops 898 AI images being called not AI. |
| 119 | [119 · Codebases Agents Can Change](119-codebases-agents-can-change/) | with nothing to run, 300 type errors per 1,000 agent PRs reach review, with 40 second changed-file checks 0; treating every red test as real sends 447 tasks per 1,000 after a flaky failure, and copying nearby code sends 547 convention breaks to review. |
