# 119 · Codebases Agents Can Change

> Level: L6 · Part 23 · Builds on: 54, 65, 66, 86

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/119-codebases-agents-can-change/). Bug cases on this topic: [Skills vs Rules in Cursor](https://frontendcasebook.com/skills-vs-rules-cursor/), [Prettier vs ESLint Boundaries](https://frontendcasebook.com/prettier-vs-linter/).
<!-- casebook:end -->

## The problem

A frontend platform team runs a monorepo of about two million lines. Within a year, coding agents were opening a third of its pull requests: dependency bumps, copy changes, small features, test fixes. Reviewers started to dread them. The agents' PRs failed CI more often than people's, broke import rules that only the senior engineers knew, used a pattern the team had been migrating away from for a year, and sometimes "fixed" a test that had failed for no reason by weakening its assertion.

The agents were not the whole problem. The repo had no checks an agent could run in under ten minutes, its conventions lived in people's heads and in half-finished migrations, and its test suite flaked often enough that red meant nothing. People had learned to work around all three; agents could not.

A codebase is ready for agents when it can tell an agent, quickly and without a person, whether a change is right. That is the same property that makes it good for new hires.

## How it works

![Diagram: task, then AGENTS.md, then fast checks](diagram.svg)

**Checks the agent can run.** `checks` follows 10,000 agent tasks. First drafts have type errors (30%), logic bugs (20%, 70% of them covered by a related test), style slips (25%) and import boundary breaks (10%).

- **Nothing the agent can run, CI after the PR opens**: per 1,000 PRs, 300 type errors, 196 logic bugs and 345 style or boundary breaks reach the PR. Each costs a CI round and a reviewer's attention.
- **The full suite, 18 minutes, behind the agent's 10 minute command limit**: exactly the same, plus 10 minutes of waiting for a run that never finishes.
- **Changed-file checks in about 40 seconds**: incremental `tsc -b` with project references (chapter 65), lint on touched files, and only the tests related to the change (`vitest related` or `vitest --changed`, Jest's `--findRelatedTests`). No type errors, 57 logic bugs (the ones no test covers) and 99 boundary breaks reach the PR, for about a minute of checks per task.
- **The same, plus import boundary rules in lint** (dependency-cruiser, or an ESLint boundaries rule; chapter 66): no boundary breaks.

The checks have to be named somewhere the agent reads. AGENTS.md, an open format its site calls a README for agents, is where tools look for build and test commands, and the site says agents will run the checks listed there and fix failures before finishing. In a monorepo the closest AGENTS.md to the edited file wins, so a package can name its own commands. Claude Code reads CLAUDE.md and GitHub Copilot reads `.github/copilot-instructions.md` for the same purpose; both also read AGENTS.md, Claude Code by default only when a repo has no CLAUDE.md.

**Flaky tests.** Google reported in 2016 that about 1.5% of its test runs give a flaky result (both pass and fail on the same code), and that almost 16% of its tests have some flakiness. A person learns which tests to ignore; an agent sees red and tries to fix it. `flaky` runs 40 related tests per task with those rates; 14% of tasks have a real bug, and 2% have a race that fails half the time.

- **Every red test is real**: 447 tasks per 1,000 chase a flaky failure, editing code or tests that were fine.
- **Re-run failing tests once**: 55 chase, but a real race that passes on the retry is hidden: 13.8 real failures per 1,000 hidden against 9.5.
- **Quarantine known flaky tests so they report but do not block**: 116 chase (new flaky tests are not quarantined yet), and 29.8 real failures are hidden, because a real bug that only a quarantined test catches no longer blocks.
- **Quarantine, but block when a quarantined test fails 3 runs in a row, and re-run the rest once**: 15 chase and 14.4 hidden, for 41.2 test runs per task.

Google's own mitigations are the same family: re-run failing tests, mark tests as flaky, and quarantine tests whose flakiness is too high while filing a bug for their owner. The owner matters (chapter 86): a quarantine with no owner is a deletion that nobody approved.

**Conventions.** `convention` makes 10,000 changes, each touching 3 of 40 conventions. Half the conventions are mid-migration, with 10% to 60% of the code still on the old pattern, and an agent copies the code it sees nearby.

- **The agent copies nearby code**: 547 convention breaks per 1,000 changes reach review.
- **Conventions written in AGENTS.md**: 53, assuming the agent follows a written rule 90% of the time.
- **The same, plus lint rules the agent runs before it finishes**: 23 reach review (the conventions no lint rule can express), and the agent fixes 30 lint errors itself.
- **The same, plus codemods that finished the migrations**: still 23, since the codemods finished only the migrations lint can check, and the agent no longer trips on those old examples.

A written rule competes with every old example in the repo. Finishing a migration removes the examples; a lint rule turns the convention into a check.

## The code

- [`tasks`, `CHECKS`, `checks`](codebases-agents-can-change.ts): what the agent can run before it opens a PR
- [`testRuns`, `FLAKY`, `flaky`](codebases-agents-can-change.ts): what a red test means
- [`conventions`, `CONVENTION`, `convention`](codebases-agents-can-change.ts): how conventions reach the agent

## Run it

```bash
npx tsx chapters/part-23/119-codebases-agents-can-change/demo.ts
npx vitest run 119-codebases-agents-can-change
```

<!-- demo-output:start -->
```text
MODEL: a large frontend monorepo where coding agents now open a third of the pull requests
[1/3] 10,000 agent tasks; first drafts have type errors (30%), logic bugs (20%, 70% covered by a related test), style slips (25%) and boundary breaks (10%)
what the agent can run before it opens the PR                     type errors in the PR, per 1,000  logic bugs in the PR  style and boundary breaks  minutes of checks per task
----------------------------------------------------------------  --------------------------------  --------------------  -------------------------  --------------------------
nothing the agent can run; CI runs after the PR opens             300                               196                   345                        0.0
the full suite, 18 min, cut off by a 10 min command limit         300                               196                   345                        10.0
changed-file checks: incremental tsc, lint, related tests (40 s)  0                                 57                    99                         1.0
the same, plus import boundary rules in lint                      0                                 57                    0                          1.1
[2/3] the same tasks run 40 related tests; 16% of tests are flaky (1.5% of all runs flake); 14% of tasks have a real bug and 2% a race that fails half the time
what a red test means to the agent                                        tasks that chased a flaky failure, per 1,000  real failures hidden, per 1,000  test runs per task
------------------------------------------------------------------------  --------------------------------------------  -------------------------------  ------------------
treat every red test as real                                              447                                           9.5                              40.0
re-run failing tests once                                                 55                                            13.8                             40.7
quarantine known flaky tests: they report but do not block                116                                           29.8                             40.0
quarantine, but block if one fails 3 runs in a row; re-run the rest once  15                                            14.4                             41.2
[3/3] 10,000 changes, each touching 3 of 40 conventions; half the conventions are mid-migration; the agent follows a written rule 90% of the time
how conventions reach the agent                              convention breaks reaching review, per 1,000 changes  lint errors the agent fixed itself
-----------------------------------------------------------  ----------------------------------------------------  ----------------------------------
the agent copies the code nearby                             547                                                   0
conventions written in AGENTS.md                             53                                                    0
the same, plus lint rules the agent runs before it finishes  23                                                    30
the same, plus codemods that finished the migrations         23                                                    0

RESULT: with nothing to run, PRs carried 300 type errors and 196 logic bugs per 1,000 tasks; an 18 minute suite behind a 10 minute limit changed nothing and cost 10 minutes; 40 second changed-file checks left 0 type errors and 57 logic bugs, and boundary rules cut style and boundary breaks from 99 to 0
        treating every red test as real sent 447 tasks per 1,000 after a flaky failure; re-running once cut that to 55 but hid 13.8 real failures against 9.5; quarantine alone hid 29.8, real bugs caught only by quarantined tests; blocking a quarantined test that fails 3 runs in a row chased 15 and hid 14.4
        copying nearby code sent 547 convention breaks per 1,000 changes to review; AGENTS.md cut that to 53; lint rules the agent runs left 23, and finishing the migrations with codemods cut the agent's lint fixes from 30 to 0
```
<!-- demo-output:end -->

## Trade-offs

Fast changed-file checks need an accurate import graph: dynamic imports, code generation and config files that affect everything all escape it, so CI still runs the full suite and a shared config change runs every test. Boundary rules have to be kept in step with the architecture, or they block legitimate changes and people learn to disable them. Quarantine trades flaky noise for hidden failures, so it needs an owner and a deadline per test. An AGENTS.md file is cheap to write and easy to let rot; keep it short, point to commands rather than describing them, and move every rule you can into a check. Codemods to finish migrations cost real engineering time that a roadmap rarely funds; agents can run them, under the same checks. All of this helps people as much as agents, which is the easiest way to get it prioritized.

**Model limits:** defect kinds in a first draft are independent; a check either catches a kind of defect or does not; related tests are found perfectly; a found defect costs one more round; flaky tests fail independently at a fixed rate; the agent follows written conventions 90% of the time regardless of file length; every convention break that lint misses reaches review.

## How it's done in production

- [AGENTS.md](https://agents.md/): the open format for instructions to coding agents, including nested files in monorepos
- [Claude Code memory](https://code.claude.com/docs/en/memory) and [GitHub Copilot repository instructions](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions): how two agents read repository guidance
- [Vitest CLI](https://vitest.dev/guide/cli.html) and [Jest CLI](https://jestjs.io/docs/cli): `related`, `--changed` and `--findRelatedTests`
- [TypeScript project references](https://www.typescriptlang.org/docs/handbook/project-references.html): incremental builds with `tsc -b`
- [dependency-cruiser](https://github.com/sverweij/dependency-cruiser): import rules between layers and packages
- [Nx: running tasks](https://nx.dev/docs/features/run-tasks): affected tasks and caching in a monorepo
- [Google Testing Blog: flaky tests at Google](https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html): flaky rates and mitigations

## Interview angle

1. What makes a codebase easy for an agent to change? *Hint:* Checks it can run quickly that say whether a change is right. *Follow-up:* What is the slowest check you would let an agent wait for?
2. Why did running the full suite help nothing? *Hint:* 18 minutes against a 10 minute limit: no signal and 10 minutes lost. *Follow-up:* How would you make the suite fit?
3. How do you pick the tests a change can affect? *Hint:* Walk the import graph backwards from the changed files; run everything when shared config changes. *Follow-up:* What escapes a static import graph?
4. Why are flaky tests worse with agents? *Hint:* An agent treats red as real: 447 tasks per 1,000 chased a flaky failure. *Follow-up:* What does quarantine cost?
5. Why not just re-run failing tests? *Hint:* A real race that passes on retry is hidden: 13.8 against 9.5 per 1,000. *Follow-up:* How would you catch races anyway?
6. Where should a team write down its coding conventions so agents follow them? *Hint:* In lint rules where they can be expressed, in AGENTS.md where they cannot, and nowhere else. *Follow-up:* Why do half-finished migrations matter so much?
7. What would you put in an AGENTS.md file, and what would you leave out? *Hint:* Commands to build, test and lint, and the rules no tool checks; the closest file wins in a monorepo. *Follow-up:* How do you stop it from going stale?
8. How would you measure whether the repo is getting better for agents? *Hint:* CI failure rate and review rounds on agent PRs, time to first green check. *Follow-up:* Would the same numbers help for people?

## Red flags

- No check that runs in under a few minutes
- Test commands that exist only in a wiki or someone's head
- Flaky tests that everyone knows to ignore
- Quarantined tests with no owner
- Import rules that only reviewers enforce
- Migrations left half done for years
- An instructions file of several thousand lines that no one maintains

## Challenges

1. **`affectedTests`**: given changed files, an import graph of already resolved paths and the list of test files, return the sorted test files that import a changed file directly or through other files, including changed test files themselves. Handle import cycles. If any changed file is in `opts.global`, return every test.
2. **`checkBoundaries`**: given each file's import specifiers and a list of layers `{ name, path, mayImport }`, resolve relative imports against the importing file and `@/` against `src/`, skip package imports and paths that climb out of the tree, assign every path to the layer with the longest matching path, and report each import from one layer into another that `mayImport` does not allow, as `{ file, imports, from, to }` in input order. Files outside every layer are not checked.

```bash
npx vitest run --config vitest.challenges.config.ts 119-codebases-agents-can-change
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-23/119-codebases-agents-can-change).

## Go further

- [Chapter 54](../../part-14/54-testing-architecture/) (testing architecture): what each layer of tests should catch
- [Chapter 65](../../part-16/65-monorepo-and-build-caching/) (monorepo and build caching): affected builds and incremental type checking
- [Chapter 66](../../part-16/66-dependency-graph-health/) (dependency graph health): boundaries between packages and layers
- [Chapter 86](../../part-19/86-team-topology-and-ownership/) (team topology and ownership): who owns a quarantined test or a convention
- [Chapter 107](../../part-22/107-reviewing-ai-edits/) (reviewing AI edits): what review still has to catch
