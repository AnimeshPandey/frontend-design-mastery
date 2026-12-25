# 51 · Experimentation and Metrics

> Level: L5 · Part 14 · Builds on: 50

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/51-experimentation-and-metrics/). Bug cases on this topic: [Checklist Onboarding With Progress](https://frontendcasebook.com/onboarding-checklist-progress/), [Pretty UI Feels More Usable](https://frontendcasebook.com/aesthetic-usability-effect/), [Anchoring in Pricing UIs](https://frontendcasebook.com/anchoring-first-number/), [Peeking at an A/B Test Invents Winners](https://frontendcasebook.com/ab-test-peeking/).
<!-- casebook:end -->

## The problem

An experiment compares two groups and asks whether the difference is bigger than chance. Two common habits make that answer wrong without anyone noticing. The first is peeking: checking the dashboard every day and stopping as soon as the result looks significant. In the demo, 10,000 A/A tests, where both arms get exactly the same experience, report a significant difference 4.9% of the time with one look at the end, which is what α = 0.05 promises, and 19.5% of the time when the test is checked 10 times and stopped at the first significant look. The second is a broken split: if 10,000 users meant to split 50/50 arrive as 52/48, something in assignment or logging is dropping users from one arm, and any result from that experiment is suspect. That split is z = 4.00, far past chance.

## How it works

![Diagram: A/A tests, then peeking, then sample ratio](diagram.svg)

`aaTest(rng, usersPerArm, looks, rate)` simulates two arms with the same conversion rate, one user at a time, and records `twoProportionZ` at each of `looks` evenly spaced checks. The z score is the difference in conversion rates divided by its standard error under the pooled rate; above `Z_95` (1.96) in either direction counts as significant at α = 0.05. `falsePositives(rng, runs, usersPerArm, looks)` repeats that and counts runs that are significant at the final look and runs that are significant at any look, which is what stopping early on the first significant peek does.

`sampleRatioZ(nA, nB, shareA)` compares the observed assignment counts with the intended share using the binomial standard error, and `srmFlagged` flags a sample ratio mismatch at |z| > 3.29, a p-value below 0.001. The threshold is strict because the check runs on every experiment and a false alarm stops a valid one.

## The code

- [`twoProportionZ`, `Z_95`](experimentation-and-metrics.ts)
- [`aaTest`, `falsePositives`](experimentation-and-metrics.ts)
- [`sampleRatioZ`, `srmFlagged`](experimentation-and-metrics.ts)

## Run it

```bash
npx tsx chapters/part-14/51-experimentation-and-metrics/demo.ts
npx vitest run 51-experimentation-and-metrics
```

<!-- demo-output:start -->
```text
MODEL: 10,000 seeded A/A tests, 1000 users per arm, 10% conversion, two-sided α = 0.05
[1/3] Both arms identical: how often does the test say they differ?
analysis                                  false positives
----------------------------------------  ---------------
one look at the end                       4.9%
peek 10 times, stop at first significant  19.5%
[2/3] Sample ratio check on 10,000 users meant to split 50/50 (flag at p < 0.001)
observed split  z     flagged
--------------  ----  -------
50.5/49.5       1.00  no
51/49           2.00  no
52/48           4.00  yes
[3/3] What the numbers mean
  Every extra look is another chance to be fooled, and a lopsided split means the experiment itself is broken.

RESULT: A/A false positives: 4.9% with one look, 19.5% peeking 10 times.
        sample ratio: a 52/48 split of 10,000 users is z = 4.00, flagged; 50.5/49.5 is not.
```
<!-- demo-output:end -->

## Trade-offs

A fixed-horizon test, analysed once at a sample size chosen in advance, keeps the false-positive rate at α but makes everyone wait, even when the effect is obvious or the change is harmful. Group sequential designs allow early looks by spending α across them; O'Brien-Fleming boundaries are strict early and close to 1.96 at the end. They cost a little power at the same sample size, and the boundaries, or the rule that sets them, must be fixed before the data arrives. Guardrail metrics such as errors and latency can be watched continuously for harm, since stopping a harmful change early is cheap. A sample ratio check is nearly free and catches broken bucketing, bots, redirects that lose users and logging that drops one arm, but it only says something is wrong, not what.

**Model limits:** conversion is one Bernoulli draw per user with independent users, the arms are exactly equal, and z uses the normal approximation. Real metrics are skewed, users return across days, and many metrics are tested at once, which raises false positives further. The comparison still holds: every additional look at a fixed α is another chance to be fooled, and a lopsided split is evidence of a bug, not of an effect.

## How it's done in production

- Evan Miller, [How not to run an A/B test](https://www.evanmiller.org/how-not-to-run-an-ab-test.html): how repeated significance testing inflates false positives
- Dmitriev, Gupta, Kim and Vaz (Microsoft), [A dirty dozen: twelve common metric interpretation pitfalls in online controlled experiments](https://exp-platform.com/Documents/2017-08%20KDDMetricInterpretationPitfalls.pdf): sample ratio mismatch and other traps, from a large experimentation platform
- Statsig, [Sequential testing](https://docs.statsig.com/experiments/advanced-setup/sequential-testing): adjusting significance so results can be checked early
- NIST/SEMATECH e-Handbook, [Chi-square goodness-of-fit test](https://www.itl.nist.gov/div898/handbook/eda/section3/eda35f.htm): the test behind a multi-arm sample ratio check

## Interview angle

1. A product manager checks an A/B test daily and ships when it turns significant. What is wrong? *Hint:* Each look is another chance for noise to cross 1.96; in the demo, A/A tests checked 10 times show a false positive 19.5% of the time instead of 4.9%. *Follow-up:* How would you let them look early without that inflation?
2. What is an A/A test for? *Hint:* Both arms get the same experience, so the share of A/A tests that come out significant measures the false-positive rate and exposes bugs in assignment, logging or analysis. *Follow-up:* How often should an experimentation platform run them?
3. What is a sample ratio mismatch and why stop the experiment? *Hint:* The observed split differs from the intended one by more than chance, such as 52/48 at 10,000 users, z = 4.00, which means users are lost or misassigned in one arm and the comparison is biased. *Follow-up:* Name three causes in a frontend.
4. How do sequential testing boundaries work? *Hint:* They spend α across the planned looks; O'Brien-Fleming thresholds are strict early and close to 1.96 at the final look, so the overall false-positive rate stays near 5%. *Follow-up:* What does that cost you?
5. Why is the sample ratio threshold stricter than 0.05? *Hint:* The check runs on every experiment, so a 5% threshold would stop one valid experiment in twenty; p < 0.001 keeps false alarms rare while still catching real bugs. *Follow-up:* How big a split does it catch at 1,000 users?
6. How can the frontend cause a sample ratio mismatch? *Hint:* A variant that crashes before logging exposure, a redirect that drops users, a slower variant whose users leave before exposure is logged, or bot traffic filtered differently per arm. *Follow-up:* Where should exposure be logged (chapter 50)?
7. Which metrics would you watch continuously while an experiment runs, and why? *Hint:* Guardrail metrics, the ones that must not get worse, such as errors, latency and crashes, watched throughout the experiment so a harmful variant can be stopped early. *Follow-up:* Why may guardrails be checked continuously when the success metric may not?
8. You test 20 metrics and one is significant. Do you ship? *Hint:* At α = 0.05 you expect about one false positive in 20 tests; name a primary metric in advance and correct for multiple comparisons on the rest. *Follow-up:* How do you report the other 19?

## Red flags

- Stopping an experiment the first time the dashboard shows significance
- Shipping on a metric chosen after looking at the results
- Ignoring a sample ratio mismatch because the result looks good
- No A/A tests, so the false-positive rate of the platform is unknown
- Logging exposure before the variant has rendered
- Twenty metrics tested at α = 0.05 with no correction

## Challenges

1. **`srmChiSquare`**: a chi-square sample ratio check for any number of arms: return the statistic, the degrees of freedom and whether it exceeds the critical value for p < 0.001.
2. **`obrienFleming`** and **`firstCrossing`**: compute O'Brien-Fleming boundaries for K looks from the final critical value, and return the first look whose |z| crosses its boundary, so that peeking 10 times keeps A/A false positives near 5%.

```bash
npx vitest run --config vitest.challenges.config.ts 51-experimentation-and-metrics
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-14/51-experimentation-and-metrics).

## Go further

- [Chapter 50](../50-feature-flags-and-rollouts/) (feature flags and rollouts): bucketing and exposure logging that experiments depend on
- [Chapter 52](../52-frontend-observability/) (frontend observability): collecting the events experiments are measured with
- [Chapter 55](../55-performance-regression-and-budgets/) (performance regression and budgets): the same noise problem for performance numbers
- Kohavi, Tang and Xu, *Trustworthy Online Controlled Experiments* (Cambridge University Press, 2020): the standard reference on running experiments at scale
