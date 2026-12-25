# 113 · Releasing Prompt and Model Changes

> Level: L5 · Part 22 · Builds on: 49, 50, 51, 92

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/113-releasing-prompt-and-model-changes/).
<!-- casebook:end -->

## The problem

A support assistant's prompt changes every week: a new rule from legal, a fix for a complaint, a tweak to tone. The prompt lived in an admin screen, the app called whatever model the provider's alias pointed to, and changes were checked by trying a few questions. Over a year it went like this:

- **Changes were judged on a handful of examples.** Looking at 10 examples shipped 163 of 280 changes that made answers worse.
- **The automated judge looked fine and was not.** It agreed with people 84.8% of the time, which sounded good until someone noticed it passed 60.0 of every 100 answers people had failed: when 85% of answers pass anyway, agreeing 85% of the time is what always saying "pass" gets you.
- **Changes went to everyone at once, including the model.** 54 changes a year skipped evaluation entirely, and 14 harmful ones hit 983,200 sessions before anyone rolled them back.

A prompt or a model is code that changes behaviour, and it needs what code releases have: tests with enough data to mean something (chapter 92), versions (chapter 49), flags and staged rollouts (chapter 50), and metrics that can tell a real change from noise (chapter 51).

## How it works

![Diagram: paired evaluation, then calibrated judges, then sliced canaries](diagram.svg)

**Evaluate on enough examples, and compare pairs.** `evaluate` judges 1,000 proposed changes, each of which moves the pass rate by 3 points either way or not at all:

- **10 examples, ship if no fewer pass**: 163 of 280 harmful changes shipped.
- **50 examples, ship if more pass**: 73 harmful shipped, and only 322 of 528 helpful ones made it.
- **400 examples, ship if more pass**: 22 harmful and 499 helpful.
- **400 examples, ship only if the 95% interval of the paired difference is above zero**: 1 harmful, but only 181 helpful; the rest wait for more evidence.

Pairing matters: both versions answer the same examples, so only the examples whose result flipped carry information, and the interval is narrower than comparing two separate pass rates (about a third narrower here). Which gate to use is a product decision: the last row trades throughput for safety, and a margin ("no more than 1 point worse") sits between the two. Evaluation tools such as promptfoo fail a CI build when a threshold is missed; the threshold needs the same statistics.

**Check the judge against people, with kappa.** `judge` grades 1,000 answers that people also graded. Raw agreement flatters a judge when most answers pass. Cohen's kappa corrects for the agreement chance alone would give, κ = (p<sub>o</sub> − p<sub>e</sub>) / (1 − p<sub>e</sub>):

- **A generic "is this answer good?" judge** agrees 84.8% of the time, with a kappa of 0.37, and passes 60.0 of every 100 answers people failed.
- **The team's written criteria** raise kappa to 0.58.
- **Criteria plus labelled passes and failures** raise it to 0.74.
- **One pass/fail criterion per call** raises it to 0.82, and the judge misses 11.3 of every 100 failures.

Landis and Koch's often-quoted bands call 0.61-0.80 substantial and 0.81-1.00 almost perfect, though the authors called them "clearly arbitrary". Report how many failures the judge catches and how many passes it keeps, separately. Zheng and colleagues found strong models agree with people's preferences over 80% of the time, about as often as people agree with each other, and named position, verbosity and self-enhancement biases. Shankar and colleagues found that people refine their criteria while grading ("criteria drift"), so teams label, write the judge and re-check it again whenever the criteria move.

**Release like code: pinned, staged and watched by slice.** `rollout` replays a year of 50 prompt releases and 4 model updates; evaluation catches 60% of the harmful ones:

- **Editing in production on a model alias that moves** skips evaluation for all 54 changes: 14 harmful changes hit 983,200 sessions.
- **Evaluating, pinning the model snapshot and switching everyone at once** cuts that to 5 harmful changes and 351,600 sessions. The ones evaluation missed hurt one slice, such as Spanish speakers or one plan, and an overall metric takes a median of 78 hours to notice a drop in 5-20% of traffic.
- **A 5% canary for 24 hours watching the overall metric** cuts that only to 221,640 sessions, because the drop is still diluted.
- **A canary watching each slice, rolling back on a drop,** catches them in 6 hours: 1,710 sessions.

Each prompt version has an id, ships behind a flag, and is logged with every answer, so an answer can be traced to the prompt and model that produced it. A model upgrade is a release like any other: pin the snapshot, evaluate the new one, and stage it.

## The code

- [`changes`, `GATE`, `evaluate`](releasing-prompt-and-model-changes.ts): how many examples, and which rule decides
- [`outputs`, `JUDGE`, `judge`](releasing-prompt-and-model-changes.ts): an LLM judge measured against people
- [`releases`, `ROLLOUT`, `rollout`](releasing-prompt-and-model-changes.ts): pinning, canaries and per-slice rollback

## Run it

```bash
npx tsx chapters/part-22/113-releasing-prompt-and-model-changes/demo.ts
npx vitest run 113-releasing-prompt-and-model-changes
```

<!-- demo-output:start -->
```text
MODEL: a support assistant whose prompt changes weekly; about 79% of evaluation examples pass, and each change moves the pass rate by -3, 0 or +3 points
[1/3] 1,000 proposed prompt changes: 50% help, 30% hurt, 20% change nothing; each is evaluated on the same examples as the current prompt
how a change is judged                                                         harmful changes shipped  helpful changes shipped  judge calls per change
-----------------------------------------------------------------------------  -----------------------  -----------------------  ----------------------
look at 10 examples; ship if no fewer pass                                     163 of 280               413 of 528               20
50 examples; ship if more pass                                                 73 of 280                322 of 528               100
400 examples; ship if more pass                                                22 of 280                499 of 528               800
400 examples; ship if the 95% interval of the paired difference is above zero  1 of 280                 181 of 528               800
[2/3] An LLM judge grades 1,000 answers that people also graded; people failed 15% of them
what the judge is given                     agrees with people  Cohen's kappa  answers people failed that the judge passed, per 100
------------------------------------------  ------------------  -------------  ----------------------------------------------------
a generic "is this answer good?" judge      84.8%               0.37           60.0
the team's written criteria                 88.8%               0.58           35.0
criteria plus labelled passes and failures  92.8%               0.74           17.5
the same, one pass/fail criterion per call  95.1%               0.82           11.3
[3/3] A year of 50 prompt releases and 4 model updates; some hurt one slice of 5-20% of 10,000 sessions an hour; evaluations catch 60% of those before release
how changes reach people                                                           changes that skipped evaluation  harmful changes that reached people  sessions hit by them  median hours to roll back
---------------------------------------------------------------------------------  -------------------------------  -----------------------------------  --------------------  -------------------------
edit prompts in production; call a model alias that moves                          54                               14                                   983,200               59
evaluate; pinned model; switch everyone at once                                    0                                5                                    351,600               78
evaluate; pinned model; 5% for a day, watching the overall metric                  0                                5                                    221,640               78
evaluate; pinned model; 5% for a day, watching each slice, rolling back on a drop  0                                5                                    1,710                 6

RESULT: looking at 10 examples shipped 163 of 280 harmful changes; 400 examples shipped 22 and 499 of 528 helpful ones; requiring the paired interval above zero shipped 1 harmful change but only 181 helpful ones
        a generic judge agreed with people 84.8% of the time with a kappa of 0.37, passing 60.0 of every 100 failures; written criteria, labelled examples and one criterion per call raised kappa to 0.82 and cut that to 11.3
        editing in production on a moving model let 14 harmful changes hit 983,200 sessions; evaluating and pinning cut that to 5 changes and 351,600 sessions; a 5% canary for 24 hours watching each slice rolled back in 6 hours and hit 1,710
```
<!-- demo-output:end -->
## Trade-offs

Bigger evaluation sets cost judge calls on every change (800 per change here) and people's time to label them; strict gates block small real improvements. An LLM judge is cheap to run but has to be re-checked against people whenever the criteria, the judge model or the product changes, which is ongoing labelling work. Per-slice monitoring needs enough traffic in each slice to see a drop, so tiny slices need longer canaries or offline coverage instead. Pinned snapshots are retired by providers on their schedule, so upgrades still happen; pinning only decides when.

**Model limits:** examples come in three fixed difficulties; changes move every example's pass chance by the same amount; the judge's error rates are fixed per setup and independent of the answer; each harmful release hurts one slice; evaluation catches 60% of harmful releases; an overall metric needs 7 hours divided by the slice's share to notice a drop, a per-slice metric 6 hours; traffic is flat.

## How it's done in production

- [Zheng et al.: judging LLM-as-a-judge](https://arxiv.org/abs/2306.05685): agreement with people, and position, verbosity and self-enhancement biases
- [Shankar et al.: who validates the validators?](https://arxiv.org/abs/2404.12272): criteria drift, and aligning judges with people
- [Hamel Husain: using LLM-as-a-judge for evaluation](https://hamel.dev/blog/posts/llm-judge/) and [Eugene Yan: evaluating LLM evaluators](https://eugeneyan.com/writing/llm-evaluators/): binary criteria, expert labels and measuring the judge
- [Cohen's kappa](https://en.wikipedia.org/wiki/Cohen%27s_kappa): the statistic and its interpretation
- [Anthropic: define success criteria and build evaluations](https://platform.claude.com/docs/en/test-and-evaluate/develop-tests) and [OpenAI: evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices): building evaluation sets
- [promptfoo: CI/CD](https://www.promptfoo.dev/docs/integrations/ci-cd/), [LangSmith: evaluation](https://docs.langchain.com/langsmith/evaluation-concepts) and [Braintrust: run experiments in CI/CD](https://docs.braintrust.dev/evaluate/run-in-ci): running evaluations on every change

## Interview angle

1. How do you know a prompt change is better? *Hint:* Paired evaluation on enough examples: 10 examples shipped 163 of 280 harmful changes, 400 shipped 22. *Follow-up:* How many examples would you need to see a 1-point change?
2. Why compare the same examples under both versions? *Hint:* Only flipped examples carry information, so the interval is narrower, by about a third here. *Follow-up:* What does that require of the evaluation set?
3. Your LLM judge agrees with people 85% of the time. Is it good? *Hint:* Check kappa: a generic judge at 84.8% had a kappa of 0.37 and passed 60.0 of every 100 failures. *Follow-up:* Which number would you put on a dashboard?
4. How would you improve a judge? *Hint:* Written criteria, labelled examples, one pass/fail criterion per call: kappa 0.82. *Follow-up:* How often do you re-check it?
5. Should the app call a model alias that the provider updates? *Hint:* No: pin a snapshot and release upgrades like any change; the alias skipped evaluation for every update. *Follow-up:* What happens when the pinned snapshot is retired?
6. How would you roll out a new prompt? *Hint:* Behind a flag, to a canary, watching each slice: 1,710 sessions hit instead of 221,640 with an overall metric. *Follow-up:* Which slices would you watch for a support assistant?
7. A change improves the overall score but hurts Spanish answers. What should the gate do? *Hint:* Reject on a slice whose interval is below zero, if it has enough examples. *Follow-up:* What if the slice has only ten examples?
8. How do you trace a bad answer back to its cause? *Hint:* Log the prompt version, model snapshot and flags with every answer. *Follow-up:* What else would you log, and what must you not?

## Red flags

- Prompts edited in an admin screen with no version or review
- "Looks better" on a handful of examples
- Comparing pass rates from different example sets
- An LLM judge reported by raw agreement only
- A judge nobody has checked against people since it was written
- Calling a model alias that changes without a release
- Watching only overall metrics during a rollout

## Challenges

1. **`gate`**: decide on a change from paired results: `old[i]` and `now[i]` say whether example `i` passed before and after. With `worse` examples that passed only before and `better` that passed only after, the difference is `(better − worse) / n`, its standard error `sqrt(worse + better − (better − worse)² / n) / n`, and the interval the difference plus or minus `z` (default 1.96) standard errors. Reject if the interval is below zero; otherwise, given `slices`, reject on the first slice by name with at least `minSlice` (default 30) examples whose own interval is below zero, naming it as `failingSlice`; otherwise ship if the low end is above `-margin` (default 0), else hold. Return `{ n, diff, low, high, decision }`. Throw a `RangeError` for empty or mismatched inputs.
2. **`judgeAgreement`**: compare a judge's labels with people's for any set of categories. Skip pairs where either label is `null`, and count them. Return `n`, `skipped`, the share of pairs that agree, Cohen's kappa (with chance agreement from each side's share of each category, and a kappa of 1 when chance agreement is 1) and `confusion[human][judge]` counts over every label seen, including zeros. Throw a `RangeError` for mismatched lengths or when no pair has both labels.

```bash
npx vitest run --config vitest.challenges.config.ts 113-releasing-prompt-and-model-changes
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-22/113-releasing-prompt-and-model-changes).

## Go further

- [Chapter 92](../../part-20/92-agent-ui-security-and-evals/) (agent UI security and evals): what to evaluate in an agent UI
- [Chapter 50](../../part-14/50-feature-flags-and-rollouts/) (feature flags and rollouts): staging any change
- [Chapter 51](../../part-14/51-experimentation-and-metrics/) (experimentation and metrics): telling a real change from noise online
- [Chapter 49](../../part-14/49-deployment-skew-and-versioning/) (deployment skew and versioning): versions that run side by side
