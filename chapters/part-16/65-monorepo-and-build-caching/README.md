# 65 · Monorepo and Build Caching

> Level: L5 · Part 16 · Builds on: 07, 64

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/65-monorepo-and-build-caching/). Bug cases on this topic: [esbuild vs webpack for Dev Speed](https://frontendcasebook.com/esbuild-vs-webpack-dev/), [Pre-commit Hooks Without Rage](https://frontendcasebook.com/husky-pre-commit-scope/), [Remote Cache in Monorepos](https://frontendcasebook.com/monorepo-turborepo-cache/), [One E2E Smoke per Critical Path](https://frontendcasebook.com/e2e-smoke-critical-path/).
<!-- casebook:end -->

## The problem

A front-end monorepo with 60 packages builds everything on every pull request. A full build is 2,127 seconds of work; on 8 CI workers it still takes 308 seconds, and most of that rebuilds packages nobody touched. Engineers respond by batching changes into larger pull requests, which makes reviews worse and failures harder to bisect. Adding workers does not fix it either: the workspace's longest dependency chain takes 202 seconds, so no amount of parallelism gets a full build under that. The fix is to build less, which needs two things the repository already knows: which packages depend on which, and what actually changed.

## How it works

![Diagram: changed files, then task hashes, then cache or rebuild](diagram.svg)

`makeWorkspace` builds a layered dependency graph: 10 utility packages, 20 libraries, 20 features and 10 apps, each taking 5 to 60 seconds to build and, above the utilities, depending on one to three packages in lower layers. `affected` walks the reverse edges from the changed packages, which is what Turborepo's `--affected` does from a git diff (`nx affected` did the same until Nx 24, which selects tasks by their declared inputs): a change to `utils-0` builds 8 of 60 packages instead of 60. A content-hash cache does better. Each task gets a key made from its own sources and the outputs it consumes, and a task whose key has been built before is skipped. If those inputs are the dependencies' public APIs (their declaration files) rather than their full outputs, an internal change rebuilds only the package itself, 1 of 60, and an API change rebuilds it and its direct dependents, 6 of 60; `apiAffected` models that. Over 300 commits, affected-only averages 6.5 builds a commit and the API-keyed cache 2.8, skipping 95.3% of package builds and cutting mean wall time from 308 seconds to 55.

`criticalPath` is the longest chain of builds through the graph and `makespan` schedules builds on a fixed number of workers in id order. Wall time can never drop below the larger of the critical path and total work divided by workers: 266 seconds for a full build on 8 workers.

## The code

- [`makeWorkspace`, `dependents`, `affected`, `apiAffected`](monorepo-and-build-caching.ts): the package graph and the two ways to choose what to rebuild
- [`criticalPath`, `makespan`, `randomCommit`, `fnv1a`](monorepo-and-build-caching.ts): wall-time bounds, a simple scheduler, commits and a hash for cache keys

## Run it

```bash
npx tsx chapters/part-16/65-monorepo-and-build-caching/demo.ts
npx vitest run 65-monorepo-and-build-caching
```

<!-- demo-output:start -->
```text
MODEL: a 60-package workspace (10 utils, 20 libs, 20 features, 10 apps), 5–60 s per build, 8 workers
[1/3] One commit changes utils-0, which 7 packages depend on, directly or not
strategy                                                built  skipped  wall time
------------------------------------------------------  -----  -------  ---------
rebuild everything                                      60     0        308 s
affected only (changed + dependents)                    8      52       117 s
content-hash cache on dependency APIs, internal change  1      59       11 s
content-hash cache on dependency APIs, API change       6      54       71 s
[2/3] 300 commits touching 1–3 packages, 30% of changes alter a public API
strategy                               mean built  builds skipped  mean wall time
-------------------------------------  ----------  --------------  --------------
rebuild everything                     60.0        0.0%            308 s
affected only (changed + dependents)   6.5         89.2%           92 s
content-hash cache on dependency APIs  2.8         95.3%           55 s
[3/3] A full rebuild: what more workers can and cannot buy
schedule                                    wall time
------------------------------------------  ---------
1 worker (sum of all builds)                2127 s
8 workers, packages in id order             308 s
lower bound: max(critical path, total / 8)  266 s
unlimited workers (critical path)           202 s

RESULT: one change to utils-0: affected-only builds 8 of 60 packages; an API-keyed cache builds 1 for an internal change, 6 for an API change.
        over 300 commits: rebuild-all 60 builds a commit, affected-only 6.5, API-keyed cache 2.8 (95.3% of builds skipped, 55 s against 308 s).
        a full rebuild takes 2127 s on one worker and 308 s on 8; no number of workers beats the 202 s critical path.
```
<!-- demo-output:end -->

## Trade-offs

Affected-only builds need nothing but the graph and a git diff, but they trust the diff: a changed lockfile or root config can affect every package while touching no package folder, so those files must be declared as global inputs. A content-hash cache is more precise and survives branch switches and reverts, because a key built once is reused, but every input has to be declared, including tool versions and environment variables; an undeclared input gives a cache hit with a wrong output, which is worse than a slow build. Keying on dependency APIs needs a build step that emits stable declaration files and a toolchain that never embeds timestamps or absolute paths. A remote cache shares results across CI machines and laptops, so a pull request often reuses its own earlier CI run, at the price of guarding writes so that one bad machine cannot poison every build.

**Model limits:** one build task per package, fixed durations, no cache download time, and API changes that reach only direct dependents (re-exported types can carry them further). Test tasks and their own inputs are left out; real pipelines also cache lint, type-check and test results per package.

## How it's done in production

- [Nx: affected](https://nx.dev/docs/features/ci-features/affected): running only the tasks whose declared inputs a change touches (whole projects and their dependents before Nx 24)
- [Turborepo: caching](https://turborepo.dev/docs/crafting-your-repository/caching) and [`turbo run --affected`](https://turborepo.dev/docs/reference/run#--affected): task hashes from declared inputs, outputs and environment variables
- [Bazel: remote caching](https://bazel.build/remote/caching) and [hermeticity](https://bazel.build/basics/hermeticity): content-addressed action caches and why undeclared inputs break them
- [TypeScript: project references](https://www.typescriptlang.org/docs/handbook/project-references.html): incremental builds where dependents read declaration output rather than source
- [pnpm: workspaces](https://pnpm.io/workspaces): how packages in one repository depend on each other
- [Wikipedia: list scheduling](https://en.wikipedia.org/wiki/List_scheduling): greedy scheduling and Graham's bound on how far it can be from the best schedule

## Interview angle

1. CI for a 60-package monorepo takes too long. Where do you start? *Hint:* Build only what a change can reach: affected-only cut one change from 60 builds to 8 in the demo, and a cache keyed on dependency APIs cut the average to 2.8. *Follow-up:* What data do you need before choosing?
2. How does a content-hash build cache decide whether to rebuild a package? *Hint:* It hashes every declared input, sources, dependency outputs, tool versions and environment, and reuses the stored output when that key was built before. *Follow-up:* What happens when an input is missing from the key?
3. Why key a package on its dependencies' declaration files instead of their full output? *Hint:* An internal change then rebuilds 1 package instead of 8, because the dependents' inputs did not change. *Follow-up:* What makes declaration output unstable?
4. Why does adding CI workers stop helping? *Hint:* Wall time is bounded below by the critical path and by total work over workers: 202 and 266 seconds for the demo's full build. *Follow-up:* How would you shorten the critical path?
5. What changes should rebuild everything even though no package folder changed? *Hint:* Root lockfiles, shared compiler or bundler configuration, CI images and global environment variables: declare them as global inputs. *Follow-up:* How do you stop that list from going stale?
6. What are the risks of a shared remote cache? *Hint:* Cache poisoning from an untrusted machine, secrets baked into outputs, and wrong hits from undeclared inputs; restrict writes to trusted CI. *Follow-up:* How do you recover once a bad artifact is cached?
7. How do you know the cache is working? *Hint:* Track hit ratio, time saved and the rate of hits that later fail, per task type, and alert on sudden drops. *Follow-up:* What would a falling hit ratio usually mean?
8. When is a monorepo the wrong choice for a front-end organization? *Hint:* When teams cannot agree on shared tooling and upgrades, or the repository's size outgrows the version control and CI it runs on. *Follow-up:* What would you choose instead, and what do you lose?

## Red flags

- Rebuilding and retesting every package on every pull request
- Declaring cache inputs by hand and never checking for missing ones
- Embedding timestamps, absolute paths or git SHAs in build outputs that feed other keys
- Letting any laptop write to the shared remote cache
- Buying more CI workers without measuring the critical path

## Challenges

1. **`taskKeys`**: Merkle-style cache keys: each package's key hashes its own source with its dependencies' keys, or with their API hashes when those are given, so a change alters exactly the keys of the packages it can reach.
2. **`schedule`**: an event-driven scheduler that, whenever a worker is free, starts the ready build with the longest remaining path to the end of the graph; on a four-package example it finishes in 8 seconds where id order takes 11.

```bash
npx vitest run --config vitest.challenges.config.ts 65-monorepo-and-build-caching
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-16/65-monorepo-and-build-caching).

## Go further

- [Chapter 07](../../part-02/07-request-waterfalls/) (request waterfalls): the same critical-path reasoning applied to network requests
- [Chapter 64](../64-module-graph-and-tree-shaking/) (module graph and tree shaking): the module-level graph inside each package
- [Chapter 54](../../part-14/54-testing-architecture/) (testing architecture): sharding and flaky tests, the other half of CI time
- [Chapter 66](../66-dependency-graph-health/) (dependency graph health): layer rules and cycle checks that keep a change's blast radius small
- [Bazel: remote caching](https://bazel.build/remote/caching): the action cache and content-addressable store behind a shared build cache
