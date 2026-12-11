# ADR NNNN: <decision in a few words>

- **Status:** proposed | accepted | superseded by ADR NNNN
- **Date:** YYYY-MM-DD
- **Deciders:** <names or teams>
- **Consulted:** <who reviewed it>

## Context

What forces are at play, with numbers. State the problem from the user's or team's side first, then the technical constraints. Example: "Product pages hydrate 410 KB of JavaScript; LCP at the 75th percentile is 3.4 s on mid-range phones against a 2.5 s target (chapter 20). Three teams ship to these pages weekly."

## Options considered

For each option, one paragraph and the evidence for and against it. At least two options, one of which is "keep what we have".

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| A | | | | |
| B | | | | |
| Keep current | | | | |

## Decision

The option chosen, in one or two sentences, and the main reason. Name what was traded away.

## Consequences

- What gets easier, and for whom.
- What gets harder, and who pays for it (on-call, CI time, onboarding).
- What must be built or changed next, with owners.

## Fitness function

How we will know this decision has stopped holding, ideally as a check that runs in CI or a dashboard alert. Example: "Route JavaScript budget of 170 KB checked on every pull request; LCP p75 per route from field data, alert when over 2.5 s for 7 days (chapters 20, 55)."

## Revisit when

The specific change in the world that should reopen this decision: a traffic level, a team count, a browser capability, a vendor price.
