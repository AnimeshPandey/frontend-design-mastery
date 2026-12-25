# 85 · Tech Debt and ROI

> Level: L6 · Part 19 · Builds on: 65, 55

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/85-tech-debt-and-roi/).
<!-- casebook:end -->

## The problem

A front-end group has 20 points of capacity for the quarter and eight candidates: three product features and five pieces of technical debt. The planning spreadsheet ranks them by value per point and fills the quarter from the top: the checkout redesign, then three small items, worth 129. The two debt items that would have been worth 149 together, a remote build cache and fixing flaky tests, never make it because each is just too big to fit after the checkout redesign. Then the build-cache proposal is rejected anyway, because nobody can say when it pays for itself.

## How it works

![Diagram: initiatives and capacity, then selection, then payback](diagram.svg)

Each `Initiative` has a size in points and a value: the cost of delay it removes, in illustrative units. `wsjf` is value per point, the ratio behind weighted shortest job first. `greedy` fills the capacity in that order and skips anything that no longer fits: the checkout redesign (8.00 per point), then search autocomplete, error monitoring and the onboarding tour, worth 129. `optimum` tries every combination, which is cheap for 8 items (256 subsets), and finds the remote build cache plus the flaky-test work, worth 149, 16% more. Ranking by ratio is a good default but fails at the edges of the capacity, exactly where big debt items sit.

`weeklySaving` prices the build cache: 60 engineers, 5 runs a day each, CI time from 24 to 9 minutes, engineers blocked for 40% of a run, $100 an hour (all illustrative): $15,000 a week. `payback` charges the $40,000 build cost and $1,200 a week to run it, with savings ramping up over 4 weeks as teams adopt it: the net position is -$7,300 in week 4 and +$6,500 in week 5. The sensitivity table is the part to show leadership: payback moves to week 9 if engineers are blocked for only 20% of a run or adoption takes 12 weeks, to week 11 if the cache only reaches 18 minutes, and never comes if it only saves one minute, because $1,000 a week of savings does not cover $1,200 a week of running costs.

## The code

- [`wsjf`, `greedy`](tech-debt-and-roi.ts): ranking by value per point and filling the capacity
- [`optimum`](tech-debt-and-roi.ts): the best combination that fits, by exhaustive search
- [`weeklySaving`, `payback`](tech-debt-and-roi.ts): what a build-time investment saves and when it pays back
- [`randomItems`](tech-debt-and-roi.ts): random initiatives for the property test

## Run it

```bash
npx tsx chapters/part-19/85-tech-debt-and-roi/demo.ts
npx vitest run 85-tech-debt-and-roi
```

<!-- demo-output:start -->
```text
MODEL: one quarter, 20 points of capacity, 8 candidate initiatives (value = cost of delay avoided, illustrative units)
[1/3] Picking the quarter's work
initiative                       kind     points  value  value per point  greedy by value per point  best combination
-------------------------------  -------  ------  -----  ---------------  -------------------------  ----------------
checkout redesign                product  11      88     8.00             yes
remote build cache               debt     10      75     7.50                                        yes
flaky test quarantine and fixes  debt     10      74     7.40                                        yes
search autocomplete              product  4       20     5.00             yes
error monitoring for the SPA     debt     3       13     4.33             yes
onboarding tour                  product  2       8      4.00             yes
design-token migration           debt     8       30     3.75
framework major upgrade          debt     12      42     3.50
[2/3] Payback of the remote build cache
week  net position
----  ------------
1     -$37,450
2     -$31,150
3     -$21,100
4     -$7,300
5     $6,500
6     $20,300
13    $116,900
26    $296,300
52    $655,100
[3/3] How payback depends on the assumptions
assumption                                      saving per week at full adoption  payback week
----------------------------------------------  --------------------------------  ----------------------
as estimated (engineers wait for 40% of a run)  $15,000                           5
engineers wait for 20% of a run                 $7,500                            9
engineers wait for 80% of a run                 $30,000                           3
cache only reaches 18 minutes                   $6,000                            11
adoption takes 12 weeks                         $15,000                           9
cache only reaches 23 minutes                   $1,000                            never (within 2 years)

RESULT: ranking by value per point picks 4 initiatives worth 129; the best combination is remote build cache and flaky test quarantine and fixes, worth 149 (16% more), 2 of them debt work.
        the build cache saves $15,000 a week at full adoption and pays back its $40,000 in week 5; at a 20% wait share it pays back in week 9, and if it only cuts one minute it never does.
```
<!-- demo-output:end -->

## Trade-offs

Putting debt and features on one scale, cost of delay, is what lets debt compete at all; the price is that every value is a rough estimate, so the ranking matters more than the numbers. Exhaustive search is fine for a quarter's worth of candidates and pointless precision if the values are guesses; its real use is showing that a big item was dropped only because of packing. A payback estimate is only as good as its weakest assumption, so show the range rather than one week, and measure the assumption (how long engineers actually wait for CI) before and after. Some debt never pays back in engineering time and is still worth doing for reliability, security or hiring; say so instead of inventing savings.

**Model limits:** values and sizes are fixed point estimates, items are independent with no prerequisites, capacity is a single number, `optimum` searches every subset, so it refuses more than 30 items, savings are linear in minutes saved, adoption ramps linearly, there is no discounting, and blocked time is the only cost of slow CI (no context switching or batching of changes).

## How it's done in production

- [Black Swan Farming: cost of delay](https://blackswanfarming.com/cost-of-delay/): pricing delay so debt and features compete on one scale
- [Martin Fowler: technical debt](https://martinfowler.com/bliki/TechnicalDebt.html) and [the debt quadrant](https://martinfowler.com/bliki/TechnicalDebtQuadrant.html): what counts as debt and how it was taken on
- [Martin Fowler: is high quality software worth the cost?](https://martinfowler.com/articles/is-quality-worth-cost.html): why internal quality speeds teams up within weeks
- [DORA: software delivery metrics](https://dora.dev/guides/dora-metrics/): what to measure before and after a platform investment
- [Bazel: remote caching](https://bazel.build/remote/caching): the kind of build investment priced here (chapter 65)
- [Knapsack problem](https://en.wikipedia.org/wiki/Knapsack_problem), [payback period](https://en.wikipedia.org/wiki/Payback_period) and [net present value](https://en.wikipedia.org/wiki/Net_present_value): the methods behind the selection and the payback

## Interview angle

1. How do you get technical debt onto a roadmap that product owns? *Hint:* Put debt and features on one scale, cost of delay, with numbers the business recognises, such as engineer hours, incidents or conversion. *Follow-up:* Which debt would you not try to price?
2. Why can ranking by value per point leave value on the table? *Hint:* It fills capacity greedily, so large items get skipped when they no longer fit: 129 against 149 for the best combination here. *Follow-up:* How would you explain that to a planning meeting?
3. How would you estimate the return on a remote build cache? *Hint:* Engineers, runs, minutes saved, the share of a run people actually wait for, and the hourly cost: $15,000 a week, paying back $40,000 in week 5. *Follow-up:* Which assumption would you measure first?
4. Which assumption moves the payback most, and how would you present that? *Hint:* Show a sensitivity table: week 9 at a 20% wait share, week 11 at 18 minutes, never at a one-minute saving. *Follow-up:* What would make you cancel the project midway?
5. How do you track whether a debt investment paid off? *Hint:* Agree the metric before starting, such as CI p50 and p90 or flaky reruns per week, and report it after the ramp period. *Follow-up:* What if the metric improved but delivery did not?
6. When would you do debt work that never pays back in time saved? *Hint:* When the return is risk: security, an unsupported framework, an on-call burden or a hiring problem, priced as expected cost of incidents. *Follow-up:* How do you price a risk that has not happened yet?
7. How do you stop debt work from becoming a permanent tax with no end? *Hint:* Time-box it, give each item a done condition and a metric, and stop when the marginal return drops. *Follow-up:* What is a debt budget, and is it a good idea?
8. A team wants to rewrite instead of refactor. How do you decide? *Hint:* Compare the cost and risk of both paths, including the freeze or parallel run, and prefer an incremental migration (chapter 67) unless the old system blocks most work. *Follow-up:* What evidence would change your mind?

## Red flags

- Debt items with no estimated value, so they always lose to features
- One payback number with no range of assumptions
- Quarter plans filled strictly top-down by ratio
- Investments with no metric agreed before the work starts
- Rewrites justified by taste rather than cost of delay

## Challenges

1. **`selectWithPrerequisites`**: the best set of initiatives within capacity where every chosen item's prerequisites are also chosen, including chains and mutual prerequisites.
2. **`discountedPayback`**: payback with each week's net saving discounted at an annual rate, returning the payback week (or none within the horizon) and the net present value at the horizon.

```bash
npx vitest run --config vitest.challenges.config.ts 85-tech-debt-and-roi
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-19/85-tech-debt-and-roi).

## Go further

- [Chapter 65](../../part-16/65-monorepo-and-build-caching/) (monorepo and build caching): where the build-time savings come from
- [Chapter 55](../../part-14/55-performance-regression-and-budgets/) (performance regression and budgets): metrics to agree before an investment
- [Chapter 67](../../part-16/67-migration-strategies/) (migration strategies): refactor and migrate instead of rewrite
- [Chapter 84](../84-decision-frameworks-and-adrs/) (decision frameworks and ADRs): recording why an investment was made
