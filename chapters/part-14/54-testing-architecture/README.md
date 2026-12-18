# 54 · Testing Architecture

> Level: L5 · Part 14 · Builds on: 15

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/54-testing-architecture/). Bug cases on this topic: [Fake Timers vs Real Timers](https://frontendcasebook.com/flaky-test-timers/).
<!-- casebook:end -->

## The problem

A test suite is only useful if a red run means something is broken. Flaky tests, which pass or fail without any code change, destroy that: 500 tests with an average flake rate of 0.2% sound reliable, but in the demo 63.9% of clean runs go red, so engineers learn to press "re-run" and stop reading failures. Retrying a failing test once brings false reds down to 2.0% and still catches every real bug, because a real bug fails every attempt. Quarantining the tests seen flaking, so they run but no longer block, takes false reds to 0.3% together with a retry, at a cost: a real bug in a quarantined test goes unnoticed, and only 92.2% of real bugs are caught. Suites are also slow, and splitting them across 8 machines in file order leaves the slowest machine 51.4% over a perfect split, while sending each test to the least-loaded machine cuts that to 12.1%.

## How it works

![Diagram](diagram.svg)

`makeSuite(rng)` builds 500 tests where 50 are flaky at 2% and the rest never flake, an average of 0.2%. `runIsRed(rng, suite, gate, brokenTest)` runs every test with up to `gate.retries` retries; a test fails if every attempt fails, and the run is red if any failed test is not in `gate.quarantined`. `brokenTest` is a test with a real bug that fails every time. `detectFlaky` looks at 100 historical runs and returns the tests that failed at least once, which is the quarantine list. `evaluateGate` runs 10,000 clean runs and 10,000 runs with a real bug in a random test, and reports how often clean runs go red and how often the bug is caught.

`testDurations` draws 500 skewed durations, most short and a few very long, as real suites are. `roundRobin` deals tests to workers in file order, and `greedy` gives each test, still in file order, to the worker with the least work so far. The demo compares each worker's total with a perfect split, the total divided by 8.

## The code

- [`makeSuite`, `runIsRed`, `detectFlaky`, `evaluateGate`](testing-architecture.ts)
- [`testDurations`, `roundRobin`, `greedy`](testing-architecture.ts)

## Run it

```bash
npx tsx chapters/part-14/54-testing-architecture/demo.ts
npx vitest run 54-testing-architecture
```

<!-- demo-output:start -->
```text
MODEL: 500 tests, 50 flaky at 2% (0.2% on average); 10,000 runs each with and without a real bug in one random test
[1/2] How often a clean run goes red, and how often a real bug is caught
gate                                  clean runs red  real bugs caught
------------------------------------  --------------  ----------------
every failure blocks                  63.9%           100.0%          
retry a failing test once             2.0%            100.0%          
quarantine 41 seen flaky in 100 runs  16.8%           93.3%           
quarantine + retry once               0.3%            92.2%           
[2/2] Sharding 500 tests with uneven durations over 8 workers (perfect balance 194.1 s)
assignment                       slowest worker  over perfect
-------------------------------  --------------  ------------
round-robin by file order        293.9 s         51.4%       
least-loaded worker, file order  217.7 s         12.1%       

RESULT: flaky suite: 63.9% of clean runs red; retry once 2.0%; quarantine + retry 0.3% but catches 92.2% of real bugs.
        sharding: round-robin's slowest worker is 51.4% over perfect balance, least-loaded 12.1%.
```
<!-- demo-output:end -->

## Trade-offs

Retries make flaky failures invisible to the merge gate, so the flakiness must be reported elsewhere, or tests get flakier without anyone noticing; a retry that passes should be recorded as a flake, not as a pass. Quarantine stops one bad test from blocking everyone, but every quarantined test is coverage switched off, so quarantine needs an owner and an expiry. Sharding by recorded duration needs timing data from previous runs, which goes stale as tests change; sorting the longest tests first (the first challenge) does better again. More shards finish sooner but each pays a fixed start-up cost, so past a point shards add cost without saving time. The shape of the suite matters more than any of this: many fast unit tests, fewer integration tests and a small number of end-to-end tests flake less and shard more evenly than a suite of mostly browser tests.

**Model limits:** flaky tests flake independently at a fixed rate, real bugs fail every time, detection is a simple "failed once in 100 runs" rule, and durations are drawn from a made-up skewed distribution. Real flakes cluster around shared causes such as time, ordering and network, and some real bugs are themselves intermittent, which a retry can hide. The numbers show the trade: retries remove noise without losing real failures, quarantine removes more noise and loses some coverage.

## How it's done in production

- Google Testing Blog, [Flaky tests at Google and how we mitigate them](https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html): flake rates at scale, retries and quarantine
- Martin Fowler, [Eradicating non-determinism in tests](https://martinfowler.com/articles/nonDeterminism.html): causes of flakiness and why quarantine needs a time limit
- Playwright, [Retries](https://playwright.dev/docs/test-retries) and [Sharding](https://playwright.dev/docs/test-sharding): tests that pass on retry are reported as flaky
- Vitest, [Improving performance](https://vitest.dev/guide/improving-performance): sharding and isolation settings
- Ham Vocke (martinfowler.com), [The practical test pyramid](https://martinfowler.com/articles/practical-test-pyramid.html): how many tests of each kind
- Wikipedia, [Longest-processing-time-first scheduling](https://en.wikipedia.org/wiki/Longest-processing-time-first_scheduling): the 4/3 bound behind the first challenge

## Interview angle

1. Each of your 500 tests flakes only 0.2% of the time. Why does CI go red so often? *Hint:* The chance that at least one test flakes is 1 minus the product of the pass rates; the demo's suite goes red on 63.9% of clean runs. *Follow-up:* How would you find which tests are responsible?
2. Do retries hide real bugs? *Hint:* Not deterministic ones, which fail every attempt, and the demo catches 100% of them with a retry; they do hide intermittent bugs, so record every pass-on-retry as a flake. *Follow-up:* Where should those flake records go?
3. What does quarantining a test cost? *Hint:* The test no longer blocks merges, so a real bug in it slips through; the demo catches 92.2% of real bugs with quarantine against 100% without. *Follow-up:* How do you make sure quarantined tests get fixed?
4. How do you split a slow suite across machines? *Hint:* By recorded duration, not file count: dealing tests in file order leaves the slowest machine 51.4% over a perfect split, the least-loaded rule 12.1%. *Follow-up:* What do you do for tests with no timing history?
5. What makes frontend tests flaky? *Hint:* Real timers and dates, animations, network calls, shared state between tests, and waiting for a fixed time instead of for a condition. *Follow-up:* How do injected clocks help (chapter 15's undo tests use the same idea)?
6. How do you decide how many end-to-end tests to have? *Hint:* Few: they are slow and flaky, so cover critical user journeys end to end and push detail down to unit and integration tests. *Follow-up:* What belongs in an integration test for a React app?
7. What is a property test and when is it worth it? *Hint:* A test that checks a rule over many generated inputs, such as "undo after any edit restores the document" (chapter 15), catching cases nobody thought to write. *Follow-up:* How do you keep a property test reproducible?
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
- GitHub Docs, [Running variations of jobs in a workflow](https://docs.github.com/en/actions/writing-workflows/choosing-what-your-workflow-does/running-variations-of-jobs-in-a-workflow): matrix jobs for shards
