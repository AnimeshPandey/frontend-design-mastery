# 54 · Testing Architecture

> Level: L5 · Part 14 · Builds on: 15

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/54-testing-architecture/). Bug cases on this topic: [MSW for Contract-First FE](https://frontendcasebook.com/contract-tests-msw/), [Line Coverage vs Risk Coverage](https://frontendcasebook.com/coverage-myth-lines/), [One E2E Smoke per Critical Path](https://frontendcasebook.com/e2e-smoke-critical-path/), [Fake Timers vs Real Timers](https://frontendcasebook.com/flaky-test-timers/).
<!-- casebook:end -->

## The problem

A test suite is only useful if a red run means something is broken. Flaky tests, which pass or fail without any code change, destroy that: 500 tests with an average flake rate of 0.2% sound reliable, but in the demo 63.9% of clean runs go red, so engineers learn to press "re-run" and stop reading failures. Retrying a failing test once brings false reds down to 2.0% and still catches every real bug, because in the model a real bug fails every attempt. Quarantining the tests seen flaking, so they run but no longer block, takes false reds to 0.3% together with a retry, at a cost: a real bug in a quarantined test goes unnoticed, and only 92.2% of real bugs are caught. Suites are also slow, and splitting them across 8 machines in file order leaves the slowest machine 51.4% over a perfect split, while sending each test to the least-loaded machine cuts that to 12.1%.

## How it works

![Diagram: flaky tests, then quarantine and retry, then shard by duration](diagram.svg)

`makeSuite(rng)` builds 500 tests where 50 are flaky at 2% and the rest never flake, an average of 0.2%. `runIsRed(rng, suite, gate, brokenTest)` runs every test with up to `gate.retries` retries; a test fails if every attempt fails, and the run is red if any failed test is not in `gate.quarantined`. `brokenTest` is a test with a real bug that fails every time. `detectFlaky` looks at 100 historical runs and returns the tests that failed at least once, which is the quarantine list. `evaluateGate` runs 10,000 clean runs and 10,000 runs with a real bug in a random test, and reports how often clean runs go red and how often the bug is caught.

`testDurations` draws 500 skewed durations, most short and a few very long, a shape the model assumes. `roundRobin` deals tests to workers in file order, and `greedy` gives each test, still in file order, to the worker with the least work so far. The demo compares each worker's total with a perfect split, the total divided by 8.

**Intermittent bugs.** The third comparison drops the model's kindest assumption, that a real bug fails every attempt. A change adds a race to one test that fails 20% of attempts (`RACE_FAIL_RATE`, a model assumption), and the code stays in every later run until someone hears of it. For each gate, `intermittentBug` works out how often the race blocks a run, how often it fails, passes on retry and is reported as a flake, and the mean number of runs before either happens; the clean-runs-red column is `evaluateGate` on the same suite. Blocking every failure hears of the race in 5 runs, but 63.9% of clean runs are red as well, so that red is easy to dismiss. One retry cuts false reds to 2.0% and stretches the wait to 25 runs; two retries cut them to 0.1% and stretch it to 125, because the race must now fail three attempts in a row. Reporting every pass-on-retry as a flake brings the wait back to 5 runs at either retry count: the retry decides what blocks, and the report keeps the signal.

## The code

- [`makeSuite`, `runIsRed`, `detectFlaky`, `evaluateGate`](testing-architecture.ts)
- [`testDurations`, `roundRobin`, `greedy`](testing-architecture.ts)
- [`RACE_GATES`, `intermittentBug`](testing-architecture.ts)

## Run it

```bash
npx tsx chapters/part-14/54-testing-architecture/demo.ts
npx vitest run 54-testing-architecture
```

<!-- demo-output:start -->
```text
MODEL: 500 tests, 50 flaky at 2% (0.2% on average); 10,000 runs each with and without a real bug in one random test
[1/3] How often a clean run goes red, and how often a real bug is caught
gate                                  clean runs red  real bugs caught
------------------------------------  --------------  ----------------
every failure blocks                  63.9%           100.0%
retry a failing test once             2.0%            100.0%
quarantine 41 seen flaky in 100 runs  16.8%           93.3%
quarantine + retry once               0.3%            92.2%
[2/3] Sharding 500 tests with uneven durations over 8 workers (perfect balance 194.1 s)
assignment                       slowest worker  over perfect
-------------------------------  --------------  ------------
round-robin by file order        293.9 s         51.4%
least-loaded worker, file order  217.7 s         12.1%
[3/3] A race that fails 20% of attempts lands in one test: how many runs until anyone hears of it
gate                                         clean runs red  race blocks the run  race reported as a flake  runs until heard of (mean)
-------------------------------------------  --------------  -------------------  ------------------------  --------------------------
every failure blocks                         63.9%           20.0%                0.0%                      5
retry a failing test once                    2.0%            4.0%                 0.0%                      25
retry a failing test up to twice             0.1%            0.8%                 0.0%                      125
retry once, report pass-on-retry as a flake  2.0%            4.0%                 16.0%                     5
retry up to twice, report pass-on-retry      0.1%            0.8%                 19.2%                     5

RESULT: flaky suite: 63.9% of clean runs red; retry once 2.0%; quarantine + retry 0.3% but catches 92.2% of real bugs.
        sharding: round-robin's slowest worker is 51.4% over perfect balance, least-loaded 12.1%.
        race failing 20% of attempts: heard of in 5 runs if every failure blocks, 25 with one retry, 125 with two; reporting pass-on-retry keeps 5 runs at 2.0% clean runs red, not 63.9%.
```
<!-- demo-output:end -->

## Trade-offs

Retries make flaky failures invisible to the merge gate, so the flakiness must be reported elsewhere, or tests get flakier without anyone noticing; a retry that passes should be recorded as a flake, not as a pass. Quarantine stops one bad test from blocking everyone, but every quarantined test is coverage switched off, so quarantine needs an owner and an expiry. Sharding by recorded duration needs timing data from previous runs, which goes stale as tests change; sorting the longest tests first (the first challenge) does better again. More shards finish sooner but each pays a fixed start-up cost, so past a point shards add cost without saving time. The shape of the suite matters more than any of this: many fast unit tests, fewer integration tests and a small number of end-to-end tests flake less and shard more evenly than a suite of mostly browser tests.

Each extra retry quiets the gate and hides intermittent bugs a little more, so a retry is only safe when a pass on retry lands somewhere a person reads; Playwright already labels such a test flaky ([Retries](https://playwright.dev/docs/test-retries)). The report does not stop the merge: with two retries the race gets through 99.2% of runs, so the flake report needs an owner who treats a test that starts flaking right after a change as a suspect, not as noise.

**Model limits:** flaky tests flake independently at a fixed rate, real bugs fail every time, detection is a simple "failed once in 100 runs" rule, and durations are drawn from a made-up skewed distribution. Real flakes cluster around shared causes such as time, ordering and network, and some real bugs are themselves intermittent, which a retry can hide. The numbers show the trade: retries remove noise without losing deterministic failures, quarantine removes more noise and loses some coverage. The intermittent-bug comparison computes exact odds for one race at a fixed rate whose attempts fail independently, counts a flake report as heard even among tests already known to flake, and ignores the time each retry adds to a run.

## How it's done in production

- Google Testing Blog, [Flaky tests at Google and how we mitigate them](https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html): flake rates at scale, retries and quarantine
- Martin Fowler, [Eradicating non-determinism in tests](https://martinfowler.com/articles/nonDeterminism.html): causes of flakiness and why tests must not stay in quarantine long
- Playwright, [Retries](https://playwright.dev/docs/test-retries) and [Sharding](https://playwright.dev/docs/test-sharding): tests that pass on retry are reported as flaky
- Vitest, [Improving performance](https://vitest.dev/guide/improving-performance): sharding and isolation settings
- Ham Vocke (martinfowler.com), [The practical test pyramid](https://martinfowler.com/articles/practical-test-pyramid.html): how many tests of each kind
- R. L. Graham, [Bounds on multiprocessing timing anomalies](https://mathweb.ucsd.edu/~ronspubs/69_02_multiprocessing.pdf) (1969): the 4/3 bound for longest-first scheduling behind the first challenge

## Interview angle

1. Your 500 tests flake only 0.2% of the time on average. Why does CI go red so often? *Hint:* The chance that at least one test flakes is 1 minus the product of the pass rates; the demo's suite goes red on 63.9% of clean runs. *Follow-up:* How would you find which tests are responsible?
2. Do retries hide real bugs? *Hint:* Not deterministic ones, which one retry still catches 100% of the time; a race failing 20% of attempts blocks only 4% of runs with one retry and goes unheard for 25 runs on average, 125 with two. *Follow-up:* Why does each extra retry hide it five times longer?
3. How do you keep retries without hiding intermittent bugs? *Hint:* Report every pass-on-retry as a flake: the 20% race is then heard of in 5 runs, as fast as blocking every failure, while clean runs go red 2.0% of the time instead of 63.9%. *Follow-up:* How would you tell a new race from the tests that already flake?
4. What does quarantining a test cost? *Hint:* The test no longer blocks merges, so a real bug in it slips through; the demo catches 92.2% of real bugs with quarantine and a retry, against 100% with the retry alone. *Follow-up:* How do you make sure quarantined tests get fixed?
5. How do you split a slow suite across machines? *Hint:* By recorded duration, not file count: dealing tests in file order leaves the slowest machine 51.4% over a perfect split, the least-loaded rule 12.1%. *Follow-up:* What do you do for tests with no timing history?
6. What makes frontend tests flaky? *Hint:* Real timers and dates, animations, network calls, shared state between tests, and waiting for a fixed time instead of for a condition. *Follow-up:* How do injected clocks help (chapter 15's undo tests use the same idea)?
7. How do you decide how many end-to-end tests to have? *Hint:* Few: they are slow and flaky, so cover critical user journeys end to end and push detail down to unit and integration tests. *Follow-up:* What belongs in an integration test for a React app?
8. CI takes 40 minutes. Where do you start? *Hint:* Measure where time goes: shard by duration, run only tests affected by the change, cache dependencies, and remove or move slow tests down the pyramid. *Follow-up:* How do you trust a run that skipped unaffected tests?

## Red flags

- Re-running the whole pipeline until it is green
- Retries with no record of which tests needed them
- Quarantined tests with no owner or expiry
- Sharding by file count with no timing data
- Fixed sleeps in tests instead of waiting for a condition
- A suite made mostly of end-to-end browser tests

## Challenges

1. **`lpt`**: longest-processing-time sharding: sort tests by duration, longest first, give each to the least-loaded worker, and return each worker's test indices. Its slowest worker is within 4/3 of the best possible.
2. **`createQuarantine`**: on an injected clock, quarantine a test after `threshold` flakes within `windowMs`, release it after `expiresMs`, report which quarantines have expired, and filter failures down to the ones that block.

```bash
npx vitest run --config vitest.challenges.config.ts 54-testing-architecture
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-14/54-testing-architecture).

## Go further

- [Chapter 15](../../part-03/15-undo-redo/) (undo and redo): a design whose rules make natural property tests
- [Chapter 51](../51-experimentation-and-metrics/) (experimentation and metrics): the same "many chances to be fooled" arithmetic
- [Chapter 55](../55-performance-regression-and-budgets/) (performance regression and budgets): telling real regressions from noise
- GitHub Docs, [Running variations of jobs in a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations): matrix jobs for shards
