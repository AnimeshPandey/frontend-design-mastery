# 56 · SLOs and Error Budgets

> Level: L5 · Part 14 · Builds on: 20, 52

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/56-slos-and-error-budgets/).
<!-- casebook:end -->

## The problem

"Pages should feel fast" is not something a team can alert on or trade against features. A service level objective (SLO) makes it precise: 99% of page views over 28 days have an Interaction to Next Paint (INP) of 200 ms or less. The 1% that may be slow is the error budget, and alerting on it is where teams go wrong. Paging whenever the last 5 minutes have more than 1% slow views raises 87 alerts in a completely healthy month in the demo, because small windows are noisy, and on-call engineers learn to ignore it. Alerting on how fast the budget is being spent, over a long and a short window together, raises 0 alerts on the same healthy month, pages 41 minutes into a release that makes 20% of views slow, after 2.2% of the month's budget is gone, and files a ticket 29.3 hours into a slow drift to 2%, which no paging alert would catch.

## How it works

![Diagram](diagram.svg)

`traffic(rng, perMinute, badRate)` produces 28 days of minute-by-minute page views, each slow with probability `badRate(minute)`, and stores running totals so any window can be summed in constant time. `burnRate(t, minute, window, budget)` is the share of slow views in the window divided by the budget: a burn rate of 1 spends exactly the budget in 28 days, and 14.4 spends 2% of it in an hour.

`RULES` are the three multi-window alerts from the Google SRE workbook. Each fires only when both its long window and its short window burn faster than its threshold: the long window makes the alert significant, and the short window makes it stop soon after the problem is fixed. `firstFire` finds the first minute a rule fires after a given start, and `naiveAlerts` counts separate alerts from the simple 5-minute rule. `budgetSpent` is the share of the month's budget used up to a minute.

## The code

- [`traffic`, `MINUTES_28_DAYS`](slos-and-error-budgets.ts)
- [`burnRate`, `budgetSpent`](slos-and-error-budgets.ts)
- [`RULES`, `fires`, `firstFire`, `naiveAlerts`](slos-and-error-budgets.ts)

## Run it

```bash
npx tsx chapters/part-14/56-slos-and-error-budgets/demo.ts
npx vitest run 56-slos-and-error-budgets
```

<!-- demo-output:start -->
```text
MODEL: SLO = 99% of page views have INP ≤ 200 ms over 28 days; 100 page views a minute, 0.3% slow when healthy
[1/2] A healthy month
alert                        alerts raised
---------------------------  -------------
last 5 minutes over 1% slow  87           
fast burn (page)             0            
medium burn (page)           0            
slow burn (ticket)           0            
[2/2] From day 10: a release makes 20% of views slow, or a drift makes 2% slow
alert               20% slow: time to alert  2% slow: time to alert
------------------  -----------------------  ----------------------
fast burn (page)    41 min                   never                 
medium burn (page)  102 min                  never                 
slow burn (ticket)  2.5 h                    29.3 h                

RESULT: healthy month: the 5-minute threshold raises 87 alerts; the burn-rate alerts raise 0.
        fast burn pages 41 min into a 20% regression (2.2% of budget spent); slow burn tickets a 2% drift after 29.3 h.
```
<!-- demo-output:end -->

## Trade-offs

A tighter SLO catches more problems but leaves less budget for releases and experiments, and a 99.9% target on a browser metric is mostly a target on users' devices and networks, which the team does not control. Multi-window alerts trade detection time for precision: they page in tens of minutes rather than five, and they ignore slow drifts until the ticket rule's three-day window notices. The budget is also a policy tool: while budget remains, the team ships; when it is spent, reliability work comes first, which only works if product and engineering agreed on that before the budget ran out. Browser SLIs depend on which page views report at all, and those are biased toward views that lasted long enough to send data (chapter 52).

**Model limits:** traffic is a constant 100 views a minute with independent slow views, there are no daily cycles or traffic spikes, and every page view reports INP. Real traffic varies by hour, low-traffic periods make short windows noisier, and views that leave quickly may never report. The thresholds and window pairs are the standard workbook values, not tuned to this data.

## How it's done in production

- Google SRE book, [Service level objectives](https://sre.google/sre-book/service-level-objectives/): SLIs, SLOs and error budgets
- Google SRE workbook, [Implementing SLOs](https://sre.google/workbook/implementing-slos/) and [Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/): budget policies and the multi-window burn-rate rules used here
- web.dev, [Interaction to Next Paint](https://web.dev/articles/inp) and [Defining the Core Web Vitals thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds): the 200 ms threshold and why it is assessed at the 75th percentile
- [web-vitals](https://github.com/GoogleChrome/web-vitals): collecting INP from real users
- Chrome for Developers, [CrUX methodology](https://developer.chrome.com/docs/crux/methodology): how field data is aggregated per origin and page

## Interview angle

1. How would you turn "the site should feel fast" into an SLO? *Hint:* Pick an SLI users feel, such as the share of page views with INP at or under 200 ms, set a target and window such as 99% over 28 days, and agree what happens when the budget runs out. *Follow-up:* Why a share of good events rather than a percentile?
2. Why not page when the last five minutes look bad? *Hint:* Short windows are noisy: the demo's 5-minute rule raises 87 alerts in a healthy month, while burn-rate alerts raise 0. *Follow-up:* What does that noise do to an on-call rotation?
3. What is a burn rate? *Hint:* The rate the budget is being spent relative to the rate that would use it exactly over the SLO window; 14.4 for an hour spends 2% of a 28-day budget. *Follow-up:* Why 14.4 in particular?
4. Why does a burn-rate alert need two windows? *Hint:* The long window decides that enough budget has gone to matter; the short window confirms it is still happening, so the alert stops minutes after a fix instead of an hour later. *Follow-up:* What goes wrong with only the long window?
5. How quickly do burn-rate alerts react? *Hint:* The demo's fast-burn rule pages 41 minutes into a 20% regression, after 2.2% of the budget is gone; a slow 2% drift is caught only by the ticket rule, after 29.3 hours. *Follow-up:* Could you page faster without bringing back the noise?
6. What should happen when the error budget is spent? *Hint:* A policy agreed in advance: pause risky launches, prioritise reliability fixes, and require approval for exceptions, so the budget actually changes decisions. *Follow-up:* Who signs that policy?
7. How do you compute a browser SLI from RUM events (chapter 52)? *Hint:* One outcome per page view: deduplicate events, take the final INP for the view, skip views with no interaction, then count good against total. *Follow-up:* How does sampling change the calculation?
8. Your SLO is met but users complain. What now? *Hint:* The SLI may not match their experience: wrong metric, wrong threshold, averaged over segments that hide one bad device class or route. *Follow-up:* Would you add more SLOs or change the one you have?

## Red flags

- An SLO of 100%, which leaves no budget and makes every slow view an incident
- Paging on short-window thresholds that fire on noise
- A single long window, so alerts keep firing an hour after the fix
- No budget policy, so a spent budget changes nothing
- Counting events instead of page views, so chatty pages dominate the SLI
- SLIs nobody outside the team can explain

## Challenges

1. **`createBurnRateAlert`**: a streaming version of the rules: feed it each minute's bad and total counts and get back the names of the rules firing now, using the same long and short window test.
2. **`sliFromEvents`**: compute the SLI from raw RUM events: ignore other metrics and repeated event ids, keep the worst INP per page view, and return good, total and their ratio.

```bash
npx vitest run --config vitest.challenges.config.ts 56-slos-and-error-budgets
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-14/56-slos-and-error-budgets).

## Go further

- [Chapter 20](../../part-04/20-web-vitals/) (web vitals): INP and the other field metrics an SLI is built from
- [Chapter 52](../52-frontend-observability/) (frontend observability): getting the events to the SLI reliably
- [Chapter 50](../50-feature-flags-and-rollouts/) (feature flags and rollouts): using the budget to gate a ramp
- [Chapter 55](../55-performance-regression-and-budgets/) (performance regression and budgets): catching regressions before they spend the budget
