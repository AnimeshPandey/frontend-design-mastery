# 50 · Feature Flags and Rollouts

> Level: L5 · Part 14 · Builds on: 26, 49

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/50-feature-flags-and-rollouts/). Bug cases on this topic: [Feature Flags and UI Flicker on First Paint](https://frontendcasebook.com/feature-flag-ui-flicker/).
<!-- casebook:end -->

## The problem

Feature flags separate deploying code from releasing it, but only if two things hold. A user must see the same variant every time, on the server and in the browser, or an experiment measures noise and server-rendered HTML disagrees with the client (chapter 26). Choosing a variant with a random number per evaluation changes 616,122 of 999,000 re-checks in the demo. And a release must reach a small share of users first, with a gate that stops it when errors rise. Shipping a build with a 5% error rate to all 100,000 users at once exposes all of them; a 1, 10, 50, 100% ramp with an error gate stops at the first stage with 992 users exposed.

## How it works

![Diagram: stable hash buckets, then staged ramp, then error gate](diagram.svg)

`fnv1a(text)` is a small, fast string hash, and `bucket(flag, user)` hashes the flag key and user id together into one of 10,000 buckets. The same inputs always give the same bucket, in any process, so the server and the client agree without talking to each other, and including the flag key means one user's buckets are independent across flags. `variant(flag, user, arms)` maps the bucket onto the arms' weights, and `inRollout(flag, user, percent)` admits buckets below `percent × 100`, so raising the percentage only ever adds users.

`assignmentReport` buckets 100,000 users into a 50/25/25 experiment, compares each arm's share with its target, and evaluates 1,000 users 1,000 times each, both by hash and by a fresh random number, to count flips. `rollout(users, flag, ramp, buildErrorRate, rng)` walks the ramp's stages, exposes the users in each, draws errors at the build's rate, and halts when a stage with enough users shows an error rate above the baseline plus the gate. It returns how many distinct users were exposed and where it stopped.

## The code

- [`fnv1a`, `bucket`](feature-flags-and-rollouts.ts)
- [`variant`, `inRollout`](feature-flags-and-rollouts.ts)
- [`assignmentReport`, `rollout`](feature-flags-and-rollouts.ts)

## Run it

```bash
npx tsx chapters/part-14/50-feature-flags-and-rollouts/demo.ts
npx vitest run 50-feature-flags-and-rollouts
```

<!-- demo-output:start -->
```text
MODEL: 100,000 users, flags evaluated by a stable hash of flag key and user id
[1/3] A 50/25/25 experiment
arm              target %  actual %
---------------  --------  --------
control          50.0      49.96
new-checkout     25.0      25.01
new-checkout-v2  25.0      25.04
  Variant changes across 1000 evaluations of 1,000 users (999,000 re-checks): stable hash 0, random per evaluation 616,122.
[2/3] Shipping a build with a 5% error rate (baseline 0.5%)
rollout                             users exposed  halted at
----------------------------------  -------------  ---------
100% at once                        100000         100%
1 → 10 → 50 → 100% with error gate  992            1%
same ramp, healthy build            100000         never
[3/3] What the numbers mean
  Hash the user, not the request, and ramp behind a gate: bad builds meet 1% of users, not all of them.

RESULT: buckets: every arm within 0.04 points of target; 0 variant flips over 1000 evaluations.
        bad build: 992 users exposed with a gated ramp against 100000 at once.
```
<!-- demo-output:end -->

## Trade-offs

Evaluating flags locally from a downloaded rule set is fast and works offline, but every client must download the rules, and rules shipped to a browser are public, so nothing secret belongs in them. Evaluating on the server keeps rules private and lets server rendering and the client agree, at the cost of a request or of embedding the values in the page. A gated ramp limits the blast radius, but every stage adds waiting time to a release, and a gate is only as good as its signal: too few users per stage and it cannot tell a bad build from noise; too tight a threshold and healthy builds stop. Flags themselves are debt: each one doubles the paths through the code until it is removed, so every flag needs an owner and an expiry.

**Model limits:** errors are independent per user, the gate looks once at the end of each stage, every user is active in every stage, and the hash is a single pass of FNV-1a (GrowthBook's SDK also uses FNV-1a; Unleash uses MurmurHash and LaunchDarkly SHA-1). The demo shows the two properties that matter: a stable hash gives sticky shares within 0.04 points of target, and a ramp bounds how many users meet a bad build.

## How it's done in production

- Martin Fowler (Pete Hodgson), [Feature toggles](https://martinfowler.com/articles/feature-toggles.html): release, experiment, ops and permission toggles, and their lifetimes
- [OpenFeature specification](https://openfeature.dev/specification/): a vendor-neutral flag evaluation API, context and hooks
- Unleash, [Stickiness](https://docs.getunleash.io/concepts/stickiness): hashing a user or session id so variants stay stable
- LaunchDarkly, [Prerequisite flags](https://launchdarkly.com/docs/home/flags/prereqs): flags that depend on other flags
- GrowthBook, [JavaScript SDK](https://docs.growthbook.io/lib/js): local evaluation with hashing in the browser
- Google SRE workbook, [Canarying releases](https://sre.google/workbook/canarying-releases/): staged exposure and the evaluation that decides whether to roll back

## Interview angle

1. How do you assign users to experiment arms so they never flip? *Hint:* Hash the flag key and a stable user id into buckets and map buckets to weights; the demo gets 0 flips over 1,000 evaluations against 616,122 with a random number per evaluation. *Follow-up:* What do you hash for a signed-out user?
2. Why include the flag key in the hash? *Hint:* Otherwise each user lands in the same bucket for every flag, so every experiment's treatment group is the same people and results are correlated. *Follow-up:* When would you deliberately share buckets across flags?
3. How do you avoid hydration mismatches with flags? *Hint:* Evaluate on the server with the same inputs and pass the values to the client, or evaluate with the same deterministic hash on both sides (chapter 26). *Follow-up:* What if the user signs in mid-session?
4. How does a gated ramp limit damage from a bad build? *Hint:* Exposing 1% first and checking errors before moving on stopped the demo's bad build at 992 users instead of 100,000. *Follow-up:* How many users does a stage need before the gate can trust its signal?
5. What is the difference between deploy and release? *Hint:* Deploy puts code on servers; release turns it on for users with a flag, so rollback is a flag change instead of a redeploy (chapter 49). *Follow-up:* What can a flag not roll back?
6. Why are long-lived flags a problem? *Hint:* Each flag doubles the possible code paths, stale flags hide dead code, and old flags get flipped by mistake; give each an owner and an expiry. *Follow-up:* How would you find flags that are safe to delete?
7. Where should flag rules be evaluated: client or server? *Hint:* Client evaluation is fast and offline but exposes rules; server evaluation keeps rules private and consistent with SSR but costs a request or page payload. *Follow-up:* How do you keep client-side flag rules from leaking unreleased features?
8. Why log exposures, and why deduplicate them? *Hint:* Analysis must count only users who actually saw a variant; logging every evaluation inflates counts and cost, so log once per user, flag and variant. *Follow-up:* What happens to the analysis if exposures are logged before the variant renders?

## Red flags

- Choosing a variant with a random number on each page load
- Hashing only the user id, so every flag gets the same user groups
- Releasing to 100% with no staged ramp or automatic stop
- Gates that check after too few users to separate a bad build from noise
- Flags with no owner or removal date
- Secrets or unreleased plans in client-side flag rules

## Challenges

1. **`resolveFlags`**: evaluate flags that require other flags: a flag is on only if it is on and all of its prerequisites resolve on; flags in a cycle resolve off and each cycle is reported once.
2. **`createExposureLogger`**: record an exposure once per user, flag and variant for the session, and send pending exposures in one batch on `flush()`.

```bash
npx vitest run --config vitest.challenges.config.ts 50-feature-flags-and-rollouts
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-14/50-feature-flags-and-rollouts).

## Go further

- [Chapter 26](../../part-06/26-ssr-hydration/) (SSR and hydration): server and client computing the same variant
- [Chapter 49](../49-deployment-skew-and-versioning/) (deployment skew and versioning): deploys that flags let you decouple from release
- [Chapter 51](../51-experimentation-and-metrics/) (experimentation and metrics): reading the results of the experiment you bucketed
- Statsig, [Feature flags overview](https://docs.statsig.com/feature-flags/overview): gates, rollouts and their metrics in one product
