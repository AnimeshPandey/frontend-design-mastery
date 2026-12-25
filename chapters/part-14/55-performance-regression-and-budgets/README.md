# 55 · Performance Regression and Budgets

> Level: L5 · Part 14 · Builds on: 17, 20

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/55-performance-regression-and-budgets/). Bug cases on this topic: [Bundle Budgets as CI Gates (Not Slide Decks)](https://frontendcasebook.com/bundle-budget-ci-gate/).
<!-- casebook:end -->

## The problem

Performance often gets worse a few percent at a time, and each step can be smaller than the noise in a single measurement. A CI check that runs a benchmark once and alarms when it is 3% slower than usual is right only about a third of the time it fires if one build in six regresses: in the demo it catches 67.1% of real 5% regressions but also alarms on 25.0% of builds that changed nothing, so the team learns to ignore it. Averaging 5 runs does not fix this, because one slow outlier drags the mean. Taking the median of several runs and setting the threshold from the spread of past runs, measured with the median absolute deviation (MAD), drops false alarms to 3.7%; with 5 runs it then catches only 41.4% of regressions, and with 15 runs 82.4% at 4.1% false alarms. Catching more regressions without more false alarms takes more runs; a lower threshold trades one for the other.

## How it works

![Diagram: noisy runs, then median and MAD, then budget gate](diagram.svg)

`measure(rng, trueMs)` returns one benchmark run: the true time with 4% Gaussian noise from `gaussian`, and on 5% of runs a slow outlier 20% to 50% longer, standing in for garbage collection or a busy CI machine. `median` and `mad` are the robust versions of the mean and the standard deviation: one outlier barely moves them. A `Detector` takes the candidate's runs and 30 runs of history and decides whether to alarm. `robust(n)` alarms when the median of n candidate runs exceeds the history median by three times `1.4826 × MAD / √n`, a robust estimate of the standard error of a mean of n runs, where 1.4826 converts a MAD into a standard deviation for normal noise.

`evaluate(rng, detector, trials, regression)` repeats the decision 1,000 times on fresh history, once with the candidate 5% slower and once unchanged, and reports the share of trials that alarmed: the catch rate and the false-alarm rate.

**Where the baseline runs.** The third comparison moves the check onto a fleet of CI machines. `machine` gives each job a machine whose speed is off the fleet average by 5% (Gaussian, `MACHINE_SPREAD`) and drifts by up to 0.1% per run either way (`DRIFT_PER_RUN`); both are the model's assumptions. `trueTimes` places the runs: a stored baseline takes one run from each of 30 earlier jobs, while the same-machine options run baseline and candidate in one job, either baseline first or interleaved (baseline, candidate, baseline). Every option uses the median-and-MAD detector from the first table. With a stored baseline, 15 candidate runs caught 52.1% of 5% regressions at 15.5% false alarms, and 45 runs made it worse, 28.4% false alarms: the candidate's runs all share one machine's speed, so more runs shrink the threshold but not that offset. Running 30 baseline runs and then 15 candidate runs on the same machine removed the offset, 6.8% false alarms and 75.2% caught; interleaving them also cancelled the drift, 4.5% and 80.3%, close to the quiet machine's 4.1% and 82.4%. At the stored baseline's cost of 15 runs, 10 baseline and 5 candidate runs interleaved caught 47.4% at 8.4% false alarms.

## The code

- [`gaussian`, `measure`](performance-regression-and-budgets.ts)
- [`median`, `mad`](performance-regression-and-budgets.ts)
- [`Detector`, `robust`, `DETECTORS`, `evaluate`](performance-regression-and-budgets.ts)
- [`machine`, `BASELINES`, `trueTimes`, `evaluateBaseline`](performance-regression-and-budgets.ts)

## Run it

```bash
npx tsx chapters/part-14/55-performance-regression-and-budgets/demo.ts
npx vitest run 55-performance-regression-and-budgets
```

<!-- demo-output:start -->
```text
MODEL: a 1,000 ms benchmark with 4% noise and 5% slow outliers; 30 runs of history; 1,000 trials each
[1/3] Detecting a 5% regression, and alarming on an unchanged build
detector                           5% regression caught  false alarms
---------------------------------  --------------------  ------------
1 run, alarm above +3%             67.1%                 25.0%
mean of 5, alarm above +3%         84.3%                 22.7%
median of 5, MAD-based threshold   41.4%                 3.7%
median of 15, MAD-based threshold  82.4%                 4.1%
[2/3] What the numbers mean
  One run cannot tell 5% from noise; a robust threshold keeps false alarms rare, and more runs buy back detection.
[3/3] Where the baseline runs, on CI machines that differ by 5% and drift up to 0.1% per run (median, MAD-based threshold)
baseline                                                 runs per check  5% regression caught  false alarms
-------------------------------------------------------  --------------  --------------------  ------------
stored from earlier jobs, 15 candidate runs              15              52.1%                 15.5%
stored from earlier jobs, 45 candidate runs              45              63.2%                 28.4%
same machine: 30 baseline runs, then 15 candidate        45              75.2%                 6.8%
same machine: 30 baseline and 15 candidate, interleaved  45              80.3%                 4.5%
same machine: 10 baseline and 5 candidate, interleaved   15              47.4%                 8.4%

RESULT: single run: catches 67.1% of 5% regressions with 25.0% false alarms.
        median + MAD: 41.4% caught with 5 runs, 82.4% with 15, at 3.7% and 4.1% false alarms.
        CI fleet: a stored baseline gives 15.5% false alarms with 15 runs and 28.4% with 45; the same machine gives 6.8% run after, 4.5% interleaved (80.3% caught), 8.4% interleaved in 15 runs.
```
<!-- demo-output:end -->

## Trade-offs

Every detector trades missed regressions against false alarms, and the ways to improve both are less noisy runs and more data: more runs per build, or a trend across many builds. Running 15 benchmarks per pull request costs CI time, so one option is a small check per change and a larger one nightly, where change-point detection such as CUSUM (the first challenge) finds small shifts that persist across several nights. Size budgets are the opposite case: bundle size is exact, not noisy, so a size check per route can be strict and run on every change, which makes it a good first budget (chapter 17). Lab benchmarks catch regressions before release but do not match users' devices; field metrics (chapter 20) show real impact but arrive after release and mix in other changes.

Where the baseline runs matters as much as how many runs there are. A stored baseline is cheap, because its runs are already paid for, but on a shared fleet its false alarms grow with every run added, so it suits only a dedicated, stable machine, the first table's setting. On a fleet, run the baseline build in the same job as the candidate and alternate them: in the model that triples the runs per check (45 instead of 15), cuts false alarms from 15.5% to 4.5% and raises the catch rate from 52.1% to 80.3%. With a fixed budget of 15 runs, interleaving 10 and 5 still halves the false alarms (8.4% against 15.5%) for a slightly lower catch rate. Chromium's perf try jobs run both arms on the same device in each iteration to remove across-device variability, and Tachometer round-robins between the versions it compares.

**Model limits:** noise is Gaussian with a fixed 4% spread plus a simple outlier rate, history is 30 runs of the same build, and every regression is a uniform 5% slowdown. Real benchmark noise drifts with machine load and is often bimodal, so real false-alarm rates are likely higher than these. The comparison holds: a single run cannot separate 5% from noise, and a robust threshold makes alarms trustworthy at the cost of runs. The fleet comparison treats machine speed as a fixed Gaussian offset and drift as linear within a job; it leaves out bimodal machines, a neighbour job that starts partway through, warm-up runs, and the time to build the baseline commit in the same job.

## How it's done in production

- web.dev, [Performance budgets 101](https://web.dev/articles/performance-budgets-101): size, timing and score budgets
- [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci): repeated lab runs and assertions in CI
- [size-limit](https://github.com/ai/size-limit): per-entry bundle size budgets that fail a build
- MongoDB Engineering, [Using change point detection to find performance regressions](https://www.mongodb.com/company/blog/engineering/using-change-point-detection-find-performance-regressions): trends across builds instead of single comparisons
- Wikipedia, [CUSUM](https://en.wikipedia.org/wiki/CUSUM) and [Median absolute deviation](https://en.wikipedia.org/wiki/Median_absolute_deviation): the statistics used here
- Chromium docs, [Perf try jobs](https://chromium.googlesource.com/chromium/src/+/main/docs/speed/perf_trybots.md#why-perf-try-jobs): each iteration runs the build with and without the patch on the same device
- [Tachometer](https://github.com/google/tachometer): a benchmark runner that round-robins between the versions it compares
- V8 blog, [The cost of JavaScript in 2019](https://v8.dev/blog/cost-of-javascript-2019): why to keep script bundles small, especially for mobile

## Interview angle

1. Your performance check runs the benchmark once and fails above +3%. Why does nobody trust it? *Hint:* Noise alone exceeds 3% often: it alarms on 25.0% of unchanged builds in the demo while catching 67.1% of real 5% regressions. *Follow-up:* How would you measure the false-alarm rate of a check you already have?
2. Why use the median and MAD instead of the mean and standard deviation? *Hint:* One outlier from garbage collection or a busy machine moves the mean and the standard deviation a lot and the median and MAD hardly at all; averaging 5 runs still alarms on 22.7% of unchanged builds. *Follow-up:* When would the mean be the better choice?
3. How do you catch smaller regressions without more false alarms? *Hint:* More runs: the robust detector catches 41.4% with 5 runs and 82.4% with 15 at about the same false-alarm rate (3.7% and 4.1%). *Follow-up:* Where do you run 15 benchmarks without slowing every pull request?
4. A metric creeps up 1% a week. How do you notice? *Hint:* Track nightly results and use change-point detection such as CUSUM, which accumulates small persistent shifts that no single comparison would flag. *Follow-up:* How do you find the change that caused it?
5. Which budget would you add first and why? *Hint:* Bundle size per route: it is exact, cheap to check on every change, and strongly linked to load and interaction time on slow devices (chapter 17). *Follow-up:* How do you budget shared chunks that every route loads?
6. Lab or field data for regression detection? *Hint:* Lab data is controlled and available before release; field data (chapter 20) is real but late and confounded. Use lab checks to block, field data to confirm and to set targets. *Follow-up:* What do you do when lab is green and field is red?
7. Your check compares a pull request's runs with a stored baseline from earlier CI jobs. Why do more runs make it worse? *Hint:* All the candidate's runs share one machine's speed, so more runs shrink the threshold but not that offset: 15 runs gave 15.5% false alarms, 45 runs 28.4%. *Follow-up:* How would you show that machine differences, not code, cause the alarms?
8. Why interleave baseline and candidate runs on one machine instead of running the baseline first? *Hint:* Drift during the job lands on whichever runs come last: baseline first gave 6.8% false alarms and 75.2% caught, interleaved 4.5% and 80.3%, close to a quiet machine's 4.1% and 82.4%. *Follow-up:* What else, besides run order, makes CI benchmarks less noisy?

## Red flags

- A single benchmark run compared against a fixed number
- A pull request's runs compared with a baseline stored from other CI machines
- Thresholds lowered until regressions are caught, ignoring false alarms
- Mean-based checks on data with outliers
- Budgets that can be raised in the same change without review
- No trend tracking, so slow creep is never seen
- Treating lab numbers as what users experience

## Challenges

1. **`cusum`**: a one-sided CUSUM over a series: accumulate how far each value exceeds `target + slack`, reset at zero, and return the index where the sum first passes `threshold`, or null. Applied to nightly medians it finds a 3% shift.
2. **`checkBudgets`**: for each route, total the sizes of the chunks it loads, compare with its budget, and name the chunk that grew most since the previous build.

```bash
npx vitest run --config vitest.challenges.config.ts 55-performance-regression-and-budgets
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-14/55-performance-regression-and-budgets).

## Go further

- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): the per-route chunks a size budget checks
- [Chapter 20](../../part-04/20-web-vitals/) (web vitals): field metrics that confirm what lab checks predict
- [Chapter 51](../51-experimentation-and-metrics/) (experimentation and metrics): false positives from repeated looks
- [Chapter 54](../54-testing-architecture/) (testing architecture): the same noise problem for flaky tests
