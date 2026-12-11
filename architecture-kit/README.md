# Architecture kit

Templates and checklists for front-end architecture decisions, written to be copied into a team's own repository. Each one points at the chapters whose demos give the numbers to reason with.

| File | Use it when | Chapters to read first |
|------|-------------|------------------------|
| [ADR template](adr-template.md) | Recording one decision that is hard to reverse: a framework, a state layer, a rendering strategy | 26, 42, 46, 65 |
| [RFC template](rfc-template.md) | Proposing a change that several teams must agree on before work starts | 66, 67, 68 |
| [Migration plan template](migration-plan-template.md) | Moving routes, packages or users from an old system to a new one without a freeze | 49, 50, 67 |

More arrives in v1.9: a capacity and cost worksheet, an architecture review checklist, a postmortem template, a catalogue of fitness functions to enforce in CI, and six worked ADRs.

## How to use them

- Keep each record short enough to read in five minutes; link to the RFC or the data for the long version.
- Put numbers in: bundle sizes, latency at a percentile, CI minutes, error rates. A decision with no numbers cannot be revisited when they change.
- Store ADRs next to the code they govern (`docs/adr/0007-….md`), numbered and never edited after acceptance; a later ADR supersedes an earlier one.
- Name the fitness function that would tell you the decision has stopped holding, and run it in CI where you can (chapters 55, 66).
