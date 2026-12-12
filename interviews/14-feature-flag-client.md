# Interview 14 · Design a feature-flag and experiment client

> 45-minute frontend system design mock. Level: L5. Chapters: 26, 49, 50, 51.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Flag count, evaluation location, SSR, experiments, kill switches |
| Estimate | 5 | Rules payload, evaluations per page, update latency, exposure events |
| API and client model | 5 | Config endpoint, evaluation context, exposure endpoint, cache |
| Component tree | 10 | Provider, evaluator, store, subscription, exposure logger |
| Deep dives | 15 | Stable bucketing, SSR agreement, rollouts, exposure logging, analysis |
| Wrap | 5 | Failure modes, flag hygiene, metrics |

## Clarifying questions

1. How many flags? → About 400 active flags across 6 apps; roughly 40 are experiments at any time.
2. Who uses them? → Engineers for release toggles and kill switches, product managers for experiments and gradual rollouts.
3. Are pages server-rendered? → Yes, the main app renders on the server and hydrates in the browser.
4. How fast must a change apply? → Kill switches within a minute for open sessions; rollout changes on the next navigation.
5. What context drives targeting? → User id or an anonymous id, country, plan, app version and device class.
6. Are rules secret? → Some flags name unreleased products, so their rules must not ship to the browser.
7. What happens if the flag service is down? → The app must still load with safe defaults.
8. How are experiment results read? → By the analytics team from exposure and conversion events in the warehouse.
9. Do flags depend on each other? → Some new features require a parent feature to be on.

## Client-cost estimate

- **Payload:** 400 flags with full rules is about 120 KB; evaluated values for one user are about 6 KB, so the browser receives values, not rules.
- **Evaluations:** a page reads about 50 flags; each read must be a map lookup, not a network call.
- **Updates:** a server-sent update stream or a 60-second poll of a version number keeps kill switches under a minute.
- **Exposures:** logging every evaluation would be 50 events per page; logging once per user, flag and variant per session is about 3.
- **Rollouts:** a 1% first stage of 2 million daily users is 20,000 users, enough for an error gate to see a bad build.

## API and client model

- `GET /v1/flags/evaluate?context=…` (server side) returns values and variants for one context; the server embeds them in the HTML for hydration.
- `GET /v1/flags/version` returns the current rules version, polled or pushed so the client knows when to refetch.
- `POST /v1/exposures` takes batched exposure events with user, flag, variant and the rules version.
- Client state: the evaluated values keyed by flag, the rules version, the evaluation context, and the set of exposures already logged this session.

## Component tree

```text
Server render
  FlagEvaluator (rules + context → values, stable hash buckets)
  HTML with embedded values and rules version
Browser
  FlagProvider (hydrates from embedded values, never re-buckets on its own)
    useFlag(key) (map lookup, logs exposure on first render of the variant)
    VersionWatcher (poll or stream, refetches values on change)
    ExposureLogger (dedupe per session, batched)
```

## Deep dives

- [50 feature flags and rollouts](../chapters/part-14/50-feature-flags-and-rollouts/): hashing the flag key and user id gives 0 variant flips over 1,000 evaluations against 616,122 flips with a random number per evaluation, so variants come from a stable hash, and the flag key is part of the hash so experiments do not share treatment groups.
- [50 feature flags and rollouts](../chapters/part-14/50-feature-flags-and-rollouts/): a 1, 10, 50, 100% ramp with an error gate exposes 992 users to a bad build against 100000 at once, so every release flag ramps behind an automatic stop tied to error and vitals metrics.
- [26 SSR and hydration](../chapters/part-06/26-ssr-hydration/): a non-deterministic input gave 1 hydration mismatch and stable inputs gave 0, so the server evaluates flags once and embeds the values, and the client hydrates from them instead of evaluating again.
- [49 deployment skew and versioning](../chapters/part-14/49-deployment-skew-and-versioning/): deleting old assets breaks 44.2% of post-deploy navigations and keeping them with a version poll breaks 0, so flag values carry the rules version and old code paths stay deployed until no open session can reach them.
- [51 experimentation and metrics](../chapters/part-14/51-experimentation-and-metrics/): peeking 10 times raises A/A false positives from 4.9% to 19.5%, and a 52/48 split of 10,000 users is z = 4.00, so the client logs exposures exactly once when the variant renders and every experiment gets a sample ratio check before anyone reads its results.

## Accessibility and security

Variants must meet the same accessibility bar as the control, so experiments go through the same review and automated checks. Never ship rules for confidential flags to the browser: evaluate those on the server and send only the value. Treat the evaluation context as data about the user: send only the attributes targeting needs, and never put personal data in exposure events.

## Wrap

Evaluate on the server with a stable hash, embed values for hydration, watch a version number for updates, and log each exposure once when the variant actually renders. Fail safe: if the flag service is unreachable, use defaults that ship the old behaviour. Watch evaluation latency on the server, exposure deduplication, sample ratio mismatches, flag count per app and flags older than their expiry.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Buckets with a stable hash of flag key and user id, and hydrates from server-embedded values so SSR and client agree.
- **Senior:** Logs exposures once per user, flag and variant when the variant renders, batched.
- **Senior:** Defines safe defaults for every flag so an outage of the flag service cannot break the app.
- **Staff:** Ties rollout stages to automatic gates on error rate and vitals, and makes kill switches reach open sessions within a minute.
- **Staff:** Requires an owner and an expiry on every flag, and reports stale flags so dead code is removed.
- **Staff:** Adds sample ratio checks and a fixed analysis plan so experiment results cannot be read early or cherry-picked.
- **Principal:** Decides which decisions go through experiments at all, and the statistical standards for shipping on a result.
- **Principal:** Weighs a vendor against an in-house service by evaluation latency, data ownership and the cost of migrating 400 flags.
- **Principal:** Sets the policy on flag debt across teams, because every live flag doubles a code path someone must test.

## Red flags

- Choosing a variant with a random number on each page load
- Evaluating flags separately on the server and the client with different inputs
- Shipping every flag's rules to the browser
- Logging an exposure on every evaluation, or before the variant renders
- Releasing to 100% with no ramp or automatic stop
- Flags with no owner or expiry

## Follow-ups

1. How do you bucket a user who signs in halfway through an experiment?
2. How do you evaluate prerequisite flags without cycles?
3. How would you make a kill switch take effect in open tabs within seconds?
4. What do you do when an experiment shows a sample ratio mismatch?
5. How would you find and remove flags nobody has changed in six months?
6. How does the client behave when the flag service returns errors for an hour?
