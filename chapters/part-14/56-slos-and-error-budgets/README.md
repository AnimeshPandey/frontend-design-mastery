# 56 · SLOs and Error Budgets

> Level: L5 · Part 14 · Builds on: 20, 52

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/56-slos-and-error-budgets/).
<!-- casebook:end -->

## The problem

"Pages should feel fast" is not something a team can alert on or trade against features. A service level objective (SLO) makes it precise: 99% of page views over 28 days have an Interaction to Next Paint (INP) of 200 ms or less. The 1% that may be slow is the error budget, and alerting on it is where teams go wrong. Paging whenever the last 5 minutes have more than 1% slow views raises 87 alerts in a completely healthy month in the demo, because small windows are noisy, and on-call engineers learn to ignore it. Alerting on how fast the budget is being spent, over a long and a short window together, raises 0 alerts on the same healthy month, pages 41 minutes into a release that makes 20% of views slow, after 2.2% of the month's budget is gone, and files a ticket 29.3 hours into a slow drift to 2%, which no paging alert would catch.

## How it works

![Diagram: good events SLI, then error budget, then burn-rate alerts](diagram.svg)

`traffic(rng, perMinute, badRate)` produces 28 days of minute-by-minute page views, each slow with probability `badRate(minute)`, and stores running totals so any window can be summed in constant time. `burnRate(t, minute, window, budget)` is the share of slow views in the window divided by the budget: a burn rate of 1 spends exactly the budget in 28 days, and 14.4 spends about 2.1% of it in an hour (the workbook picked 14.4 as 2% of a 30-day budget).

`RULES` are the three multi-window alerts from the Google SRE workbook. Each fires only when both its long window and its short window burn faster than its threshold: the long window makes the alert significant, and the short window makes it stop soon after the problem is fixed. `firstFire` finds the first minute a rule fires after a given start, and `naiveAlerts` counts separate alerts from the simple 5-minute rule. `budgetSpent` is the share of the month's budget used up to a minute.

**Rollback.** The third comparison asks what the short window is for, since it never makes an alert fire sooner. The 20% release from the second comparison is rolled back after 3 hours, long enough for all three rules to fire, and `alertSpan` measures how long each alert keeps firing after the fix, which the workbook calls [reset time](https://sre.google/workbook/alerting-on-slos/#alerting-considerations). Each long window alone fires at the same minute as its pair (41 min, 102 min and 2.5 h), but it keeps firing until enough slow minutes have left it: 18 min for the 1-hour window, 4.3 h for 6 hours and 2.9 days for 3 days. With a short window [1/12 the length of the long one](https://sre.google/workbook/alerting-on-slos/#6-multiwindow-multi-burn-rate-alerts), as the workbook recommends, the alerts clear 1 min, 21 min and 5.8 h after the rollback. The workbook warns that long reset times lead to confusion or to issues being ignored: while the alert is still firing, on-call cannot tell whether the rollback worked, and a second regression raises no new alert.

## The code

- [`traffic`, `MINUTES_28_DAYS`](slos-and-error-budgets.ts)
- [`burnRate`, `budgetSpent`](slos-and-error-budgets.ts)
- [`RULES`, `fires`, `firstFire`, `naiveAlerts`](slos-and-error-budgets.ts)
- [`WINDOW_CHOICES`, `alertSpan`](slos-and-error-budgets.ts)

## Run it

```bash
npx tsx chapters/part-14/56-slos-and-error-budgets/demo.ts
npx vitest run 56-slos-and-error-budgets
```

<!-- demo-output:start -->
```text
MODEL: SLO = 99% of page views have INP ≤ 200 ms over 28 days; 100 page views a minute, 0.3% slow when healthy
[1/3] A healthy month
alert                        alerts raised
---------------------------  -------------
last 5 minutes over 1% slow  87
fast burn (page)             0
medium burn (page)           0
slow burn (ticket)           0
[2/3] From day 10: a release makes 20% of views slow, or a drift makes 2% slow
alert               20% slow: time to alert  2% slow: time to alert
------------------  -----------------------  ----------------------
fast burn (page)    41 min                   never
medium burn (page)  102 min                  never
slow burn (ticket)  2.5 h                    29.3 h
[3/3] The 20% release is rolled back after 3 hours: how long each alert keeps firing after the fix
alert                                 time to alert  still firing after the rollback
------------------------------------  -------------  -------------------------------
1 h window only, burn over 14.4       41 min         18 min
1 h and 5 min windows (fast burn)     41 min         1 min
6 h window only, burn over 6          102 min        4.3 h
6 h and 30 min windows (medium burn)  102 min        21 min
3-day window only, burn over 1        2.5 h          2.9 days
3 days and 6 h windows (slow burn)    2.5 h          5.8 h

RESULT: healthy month: the 5-minute threshold raises 87 alerts; the burn-rate alerts raise 0.
        fast burn pages 41 min into a 20% regression (2.2% of budget spent); slow burn tickets a 2% drift after 29.3 h.
        rolled back after 3 h: a long window alone keeps firing 18 min (1 h), 4.3 h (6 h) and 2.9 days (3 days) past the fix; its short window cuts that to 1 min, 21 min and 5.8 h.
```
<!-- demo-output:end -->

## Trade-offs

A tighter SLO catches more problems but leaves less budget for releases and experiments, and a 99.9% target on a browser metric is mostly a target on users' devices and networks, which the team does not control. Multi-window alerts trade detection time for precision: they take tens of minutes to page a 20% regression that the 5-minute threshold flags within a minute, and they ignore slow drifts until the ticket rule's three-day window notices. The budget is also a policy tool: while budget remains, the team ships; when it is spent, reliability work comes first, which only works if product and engineering agreed on that before the budget ran out. Browser SLIs depend on which page views report at all, and those are biased toward views that lasted long enough to send data (chapter 52).

Always pair a long window with a short one. In the rollback comparison the short window never delayed an alert, and it cut the time each alert outlived the fix by a factor of about 12 to 18. Even paired, an alert is a slow signal that a fix worked: the medium-burn page took 21 min to clear and the ticket 5.8 h, so after a rollback, watch the short-window burn rate itself rather than waiting for the alert to stop.

**Model limits:** traffic is a constant 100 views a minute with independent slow views, there are no daily cycles or traffic spikes, and every page view reports INP. Real traffic varies by hour, low-traffic periods make short windows noisier, and views that leave quickly may never report. The thresholds and window pairs are the standard workbook values, not tuned to this data. The rollback comparison returns every view to the healthy rate in the minute of the rollback, so it leaves out pages loaded earlier that keep running the slow release, and it ignores how long the monitoring system takes to collect and evaluate data.

## How it's done in production

- Google SRE book, [Service level objectives](https://sre.google/sre-book/service-level-objectives/): SLIs, SLOs and error budgets
- Google SRE workbook, [Implementing SLOs](https://sre.google/workbook/implementing-slos/) and [Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/): budget policies and the multi-window burn-rate rules used here
- web.dev, [Interaction to Next Paint](https://web.dev/articles/inp) and [Defining the Core Web Vitals thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds): the 200 ms threshold and why it is assessed at the 75th percentile
- [web-vitals](https://github.com/GoogleChrome/web-vitals): collecting INP from real users
- Chrome for Developers, [CrUX methodology](https://developer.chrome.com/docs/crux/methodology): how field data is aggregated per origin and page

## Interview angle

1. How would you turn "the site should feel fast" into an SLO? *Hint:* Pick an SLI users feel, such as the share of page views with INP at or under 200 ms, set a target and window such as 99% over 28 days, and agree what happens when the budget runs out. *Follow-up:* Why a share of good events rather than a percentile?
2. Why not page when the last five minutes look bad? *Hint:* Short windows are noisy: the demo's 5-minute rule raises 87 alerts in a healthy month, while burn-rate alerts raise 0. *Follow-up:* What does that noise do to an on-call rotation?
3. What is a burn rate? *Hint:* The rate the budget is being spent relative to the rate that would use it exactly over the SLO window; 14.4 for an hour spends 2% of a 30-day budget, about 2.1% of a 28-day one. *Follow-up:* Why 14.4 in particular?
4. Why pair the long window with a short one if the short one never makes the alert fire sooner? *Hint:* Reset time: after a 3-hour regression was rolled back, the 1-hour window alone kept firing for 18 min and the 3-day window for 2.9 days; with their short windows, 1 min and 5.8 h. *Follow-up:* How long should the short window be, and why?
5. How quickly do burn-rate alerts react? *Hint:* The demo's fast-burn rule pages 41 minutes into a 20% regression, after 2.2% of the budget is gone; a slow 2% drift is caught only by the ticket rule, after 29.3 hours. *Follow-up:* Could you page faster without bringing back the noise?
6. What should happen when the error budget is spent? *Hint:* A policy agreed in advance: pause risky launches, prioritise reliability fixes, and name who settles disagreements, so the budget actually changes decisions. *Follow-up:* Who signs that policy?
7. How do you compute a browser SLI from RUM events (chapter 52)? *Hint:* One outcome per page view: deduplicate events, take the final INP for the view, skip views with no interaction, then count good against total. *Follow-up:* How does sampling change the calculation?
8. You rolled back a slow release 10 minutes ago and the medium-burn page is still firing. Did the rollback fail? *Hint:* Not necessarily: after a good rollback that pair took 21 min to clear, and a 6-hour window alone 4.3 h; read the 5-minute burn rate to see whether views are healthy again. *Follow-up:* What could keep a frontend's slow views up after the rollback?

## Red flags

- An SLO of 100%, which leaves no budget and makes every slow view an incident
- Paging on short-window thresholds that fire on noise
- A single long window, so a 1-hour alert keeps firing up to an hour after the fix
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
- [Chapter 50](../50-feature-flags-and-rollouts/) (feature flags and rollouts): halting a ramp when errors rise
- [Chapter 55](../55-performance-regression-and-budgets/) (performance regression and budgets): catching regressions before they spend the budget
