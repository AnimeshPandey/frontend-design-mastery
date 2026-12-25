# 84 · Decision Frameworks and ADRs

> Level: L6 · Part 19 · Builds on: 50, 67

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/84-decision-frameworks-and-adrs/).
<!-- casebook:end -->

## The problem

A team must choose a rendering strategy for a new product area. Someone builds a weighted decision matrix, "static pages + islands" comes out on top with 3.80 against 3.70 for SSR, and the matrix goes into the slide deck as the reason. Nobody notices that moving the weight on team familiarity from 0.25 to 0.286 would have picked the third-placed client-side SPA instead. In the same quarter the team runs the same heavyweight review, an RFC and a review board, for the import-order lint rule as for the auth session model, so small decisions wait a week and people start making big ones in pull-request comments to avoid the process.

## How it works

![Diagram: weighted options, then sensitivity, then one-way and two-way doors](diagram.svg)

`totals` scores four rendering options on five criteria (1 to 5, illustrative) with weights that sum to 1: islands 3.80, SSR with hydration 3.70, a client-side SPA 3.65, server components 3.50. `flipPoint` finds, for each criterion, the smallest change in its weight (with the other weights scaled to keep the sum at 1) that changes the winner. Because every total is linear in that weight, the crossing point is exact: team familiarity +0.036 or performance -0.037 brings islands, SSR and the SPA level, then hands the decision to the SPA, as do SEO -0.045 and interactivity +0.059; operating cost -0.094 hands it to SSR. A matrix whose top two options are this close has not made the decision; it has shown which weight the decision rests on, and that weight is what the team should argue about and record.

`isOneWay` sorts decisions into one-way doors (two engineer-weeks or more to undo, or more than one team affected) and two-way doors. Of 12 decisions from one quarter, 6 are one-way. `review` prices three policies with illustrative constants: a heavy review costs 16 reviewer hours and 7 days of waiting and gets 10% of calls wrong; a light review costs 1 hour and gets 30% wrong; a wrong call costs its undo time. Heavy review of everything costs 192 reviewer hours, 84 days of waiting and 8.6 expected weeks of rework; light review of everything costs 12 hours but 25.8 weeks of rework, and puts 6 one-way doors through a light process. Reviewing by door type costs 102 hours and 42 days for 9.4 weeks of rework: almost all of the safety for about half the cost.

## The code

- [`totals`, `winner`](decision-frameworks-and-adrs.ts): the weighted decision matrix
- [`reweight`, `flipPoint`](decision-frameworks-and-adrs.ts): the exact weight change that flips the winner
- [`isOneWay`, `review`, `REVIEW`](decision-frameworks-and-adrs.ts): one-way and two-way doors and the cost of each review policy
- [`randomMatrix`](decision-frameworks-and-adrs.ts): random matrices for the property test

## Run it

```bash
npx tsx chapters/part-19/84-decision-frameworks-and-adrs/demo.ts
npx vitest run 84-decision-frameworks-and-adrs
```

<!-- demo-output:start -->
```text
MODEL: choosing a rendering strategy for a new product area with a weighted decision matrix (scores 1-5, illustrative)
[1/3] Weighted scores
option                  performance (0.3)  team familiarity (0.25)  SEO (0.15)  interactivity (0.15)  operating cost (0.15)  weighted total
----------------------  -----------------  -----------------------  ----------  --------------------  ---------------------  --------------
client-side SPA         2                  5                        2           5                     5                      3.65
SSR with hydration      3                  4                        5           4                     3                      3.70
static pages + islands  5                  2                        5           3                     4                      3.80
server components       4                  2                        5           4                     3                      3.50
[2/3] How far each weight must move before the winner changes
criterion         weight  change that flips the winner  new winner
----------------  ------  ----------------------------  ------------------
performance       0.3     -0.037                        client-side SPA
team familiarity  0.25    +0.036                        client-side SPA
SEO               0.15    -0.045                        client-side SPA
interactivity     0.15    +0.059                        client-side SPA
operating cost    0.15    -0.094                        SSR with hydration
[3/3] Twelve decisions from one quarter: review depth by policy
policy                           reviewer hours  days decisions wait  one-way doors reviewed lightly  expected rework (engineer-weeks)
-------------------------------  --------------  -------------------  ------------------------------  --------------------------------
heavy review for every decision  192             84                   0                               8.6
light review for every decision  12              0                    6                               25.8
review depth by door type        102             42                   0                               9.4

RESULT: static pages + islands wins with 3.80, but moving the team familiarity weight by +0.036 hands it to client-side SPA; record which weight the decision rests on.
        6 of 12 decisions are one-way doors; reviewing by door type costs 102 reviewer hours against 192 for heavy review of everything, with 9.4 expected rework weeks against 8.6, while light review of everything risks 25.8 (wrong-call rates 0.1 and 0.3, illustrative).
```
<!-- demo-output:end -->

## Trade-offs

A decision matrix makes the criteria and their weights explicit, which is its real value: people can disagree about a number instead of about a conclusion. It also invents precision, because scores of 1 to 5 hide large uncertainty, and the weights can be tuned until the preferred option wins. Sensitivity analysis keeps it honest; if the winner flips within the range of reasonable weights, the decision rests on judgement and the record should say so. Splitting review by door type saves time, but someone has to classify each decision, and the costly mistake is calling a one-way door two-way; a feature flag or an adapter layer (chapters 50, 67) can turn some one-way doors into two-way ones and is often worth more than a longer review. An ADR is a page or two, cheap to write; its value shows up a year later, when someone asks why and the answer, with its numbers and its revisit trigger, is in the repository.

**Model limits:** scores and weights are point values with no uncertainty, totals are linear, the one-way threshold is a fixed rule, review costs and wrong-call rates are illustrative constants, a wrong call always costs its full undo time, and review quality does not depend on the reviewers.

## How it's done in production

- [Michael Nygard: documenting architecture decisions](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions) and [adr.github.io](https://adr.github.io/): the 2011 post that popularised ADRs, and the templates and tools around them
- [Joel Parker Henderson: ADR examples and templates](https://github.com/architecture-decision-record/architecture-decision-record): many worked templates
- [Thoughtworks Radar: lightweight ADRs](https://www.thoughtworks.com/radar/techniques/lightweight-architecture-decision-records): ADRs kept in source control with the code; [Microsoft: architecture decision records](https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record): an append-only log where a new ADR supersedes an accepted one
- [Andrew Harmel-Law: scaling the practice of architecture, conversationally](https://martinfowler.com/articles/scaling-architecture-conversationally.html): the advice process as an alternative to a review board
- [Amazon 2016 shareholder letter](https://www.aboutamazon.com/news/company-news/2016-letter-to-shareholders): reversible two-way-door decisions and a lightweight process for them
- [RFC 7282: on consensus and humming in the IETF](https://www.rfc-editor.org/rfc/rfc7282.html): rough consensus, and addressing objections rather than counting votes
- [Multiple-criteria decision analysis](https://en.wikipedia.org/wiki/Multiple-criteria_decision_analysis) and [sensitivity analysis](https://en.wikipedia.org/wiki/Sensitivity_analysis): the methods behind the matrix and the flip point

## Interview angle

1. How would you use a weighted decision matrix without letting it decide for you? *Hint:* Use it to make criteria and weights explicit, then check sensitivity: here islands won 3.80 to 3.70, but a 0.036 change in one weight flipped it. *Follow-up:* What would you write in the ADR about that weight?
2. How do you decide how much review a decision needs? *Hint:* Classify by reversibility and blast radius: one-way doors get the heavy process, two-way doors the light one, which cost 102 against 192 reviewer hours here. *Follow-up:* How do you catch a one-way door someone labelled two-way?
3. How can you turn a one-way door into a two-way door? *Hint:* Put the choice behind a feature flag, an adapter or an interface so the switch cost falls below a couple of weeks (chapters 50 and 67). *Follow-up:* When is that abstraction not worth its cost?
4. What makes an ADR useful a year later? *Hint:* The context with numbers, the options including keeping the current system, the trade-off named, a fitness function, and a specific revisit trigger. *Follow-up:* How do you supersede an ADR without editing it?
5. How do you run a decision when senior engineers disagree? *Hint:* Agree on the criteria and the facts first, find the weight the decision rests on, seek advice from those affected, then decide and record dissent. *Follow-up:* What is disagree and commit, and when does it fail?
6. What would you do if light review produced an expensive mistake? *Hint:* Check whether the decision was misclassified, and add a cheap guard such as a reversibility question to the template rather than making every review heavy. *Follow-up:* How would you measure whether the process is working?
7. How do you keep decision records from becoming paperwork? *Hint:* Keep them short enough to read in five minutes, store them next to the code, require them only for one-way doors, and link them from pull requests. *Follow-up:* Who should own the ADR index?
8. When is a review board the right tool? *Hint:* For decisions with a wide blast radius across many teams and a high undo cost, such as auth or the build system, where coordination matters more than speed. *Follow-up:* What does the advice process do instead?

## Red flags

- A decision matrix presented as the decision, with no sensitivity check
- The same review process for a lint rule and an auth model
- ADRs with no numbers, no options and no revisit trigger
- Decisions made in pull-request comments to avoid the process
- Editing accepted ADRs instead of superseding them

## Challenges

1. **`rankStability`**: Monte Carlo sensitivity: perturb every weight by up to a given spread, renormalise, and report how often each option wins across the samples, using an injected random number generator.
2. **`lintAdr`**: check an ADR against this repository's template: a valid status and calendar date, all six sections, at least two options including keeping the current system, numbers in the context, and a revisit trigger.

```bash
npx vitest run --config vitest.challenges.config.ts 84-decision-frameworks-and-adrs
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-19/84-decision-frameworks-and-adrs).

## Go further

- [Chapter 50](../../part-14/50-feature-flags-and-rollouts/) (feature flags and rollouts): making decisions reversible
- [Chapter 67](../../part-16/67-migration-strategies/) (migration strategies): what it costs to undo a one-way door
- [Architecture kit](../../../architecture-kit/): the ADR template and the worked ADRs
- [Chapter 56](../../part-14/56-slos-and-error-budgets/) (SLOs and error budgets): numbers worth putting in an ADR's context
