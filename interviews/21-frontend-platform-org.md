# Interview 21 · Plan the front-end architecture for a 200-engineer organization

> 45-minute frontend system design mock. Level: L6. Chapters: 52, 54, 55, 56, 65, 66, 67, 68.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Current pain, product surfaces, team topology, constraints, what "good" looks like in a year |
| Estimate | 5 | CI minutes, change volume, flaky-test cost, deploy frequency, performance budget |
| API and client model | 5 | Platform interfaces: design-system API, build and release services, telemetry contracts |
| Component tree | 10 | Platform layers: repository, build, test, release, runtime, observability, governance |
| Deep dives | 15 | Builds, tests, performance gates, boundaries, migration, reliability targets |
| Wrap | 5 | Sequencing, platform metrics, what to stop doing |

## Clarifying questions

1. What hurts today? → CI takes 45 minutes, a third of red builds are flaky tests, releases are weekly and a bad release takes the whole site down.
2. What do the 200 engineers build? → A consumer web app, an admin console and a shared design system, in about 25 product teams.
3. How is the code organized? → One repository, a single build, a mix of a 6-year-old framework and a newer React codebase.
4. Is there a platform team? → Four engineers informally maintain the build; nobody owns performance or the design system full time.
5. What are the business constraints? → No feature freeze longer than two weeks; hiring 50 more front-end engineers this year.
6. How is quality measured now? → Lighthouse runs on a few pages; there are no field metrics, no error budgets and no ownership of alerts.
7. What does leadership want in a year? → Teams deploy independently and daily, the site stays fast, and incidents are found before customers report them.
8. Are there compliance requirements? → Accessibility conformance to WCAG 2.2 AA for the consumer app, and audit logs for the admin console.
9. Can we change tools? → Yes, but every migration must keep the product shipping.

## Client-cost estimate

- **CI:** 200 engineers merging about 400 changes a week at 45 minutes each is 300 CI hours a week; affected-only builds and caching should cut most of it.
- **Flaky tests:** with 50 tests failing randomly 2% of the time, about 64% of clean runs go red; at 400 runs a week that is over 250 needless reruns.
- **Performance:** a budget of 170 KB of JavaScript per route for the consumer app and LCP under 2.5 s at the 75th percentile, checked per pull request.
- **Ownership:** 25 teams and about 60 areas of code; every area needs exactly one owning team for alerts and reviews.
- **Platform team size:** about 8-10% of front-end engineers, so 16-20 people across build, design system and observability.

## API and client model

The platform's "API" is the set of interfaces product teams consume:

- `POST /v1/builds` with a commit and the affected packages, returning cached task results or scheduling work; results are stored by content hash in a remote cache.
- `GET /v1/budgets/{route}` returns the route's size and vitals budgets; the CI check compares the pull request's numbers against it.
- `POST /v1/telemetry/events` receives errors, vitals and custom events tagged with release, route and owning team.
- Design-system packages with API reports, semver and per-component entry points; a deprecation policy with codemods.
- An ownership file mapping every folder to a team, used by code review, alert routing and error triage.

## Component tree

```text
Repository (monorepo, workspace packages, ownership file)
  Build: task graph, affected detection, remote content-hash cache
  Test: unit and component per package, sharded e2e, flaky-test quarantine
  Gates: boundary rules, API reports, size and performance budgets
Release
  Per-area deploys, feature flags, staged rollout with automatic stop
Runtime
  App shell, design system, shared services (auth, flags, telemetry)
Observability
  Field vitals and errors per route and team, SLOs, burn-rate alerts
Governance
  RFCs and ADRs, platform roadmap, deprecation policy
```

## Deep dives

- [65 monorepo and build caching](../chapters/part-16/65-monorepo-and-build-caching/): one change rebuilt 8 of 60 packages with affected-only builds and an API-keyed cache averaged 2.8, with mean wall time 55 s against 308 s, so the first platform investment is the task graph and a remote cache, before any repository split.
- [54 testing architecture](../chapters/part-14/54-testing-architecture/): a flaky suite turned 63.9% of clean runs red, retry once 2.0%, and quarantine plus retry 0.3% while still catching 92.2% of real bugs, so flaky tests are quarantined automatically with an owner and a deadline, never deleted silently.
- [55 performance regression and budgets](../chapters/part-14/55-performance-regression-and-budgets/): a single run caught 67.1% of 5% regressions with 25.0% false alarms, the median of 15 runs 82.4% at 4.1%, so performance gates use repeated runs and robust statistics, or teams learn to ignore them.
- [66 dependency graph health](../chapters/part-16/66-dependency-graph-health/): with no check 57 of 104 modules ended up in cycles after a year, with a layer rule plus a cycle check 0, so boundaries are rules in CI with a baseline that only shrinks.
- [67 migration strategies](../chapters/part-16/67-migration-strategies/): busiest-first moved 76.9% of traffic by sprint 3, and a 5% canary cut the worst exposure to 0.1%, so the old framework is replaced route by route without a feature freeze.
- [56 SLOs and error budgets](../chapters/part-14/56-slos-and-error-budgets/): a naive threshold raised 87 alerts in a healthy month and multi-window burn-rate alerts none, so each team gets SLOs on its routes and burn-rate alerts routed through the ownership file.
- [68 component API design](../chapters/part-16/68-component-api-design/): 326 of 550 breaking prop changes removed nothing, so the design system's public API is a reviewed report and breaking changes ship only in planned majors with codemods.

## Accessibility and security

Accessibility is a platform concern: design-system components carry the keyboard and screen-reader behaviour, automated checks run in CI per route, and each team owns manual audits of its flows against WCAG 2.2 AA. Security defaults live in the shell and build: a strict Content Security Policy, dependency scanning with an owner per finding, and no secrets in client bundles. The remote build cache accepts writes only from trusted CI runners.

## Wrap

Order the work by the time it gives back: build caching and flaky-test quarantine first (they return hours a week to every engineer), then ownership and field telemetry, then budgets and SLOs, then boundary rules and the migration. Measure the platform with lead time, deploy frequency, change failure rate, time to restore, CI minutes per change, flaky-test rate, and route-level vitals. Stop the weekly release train once per-area deploys and automatic rollback are in place.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Proposes affected-only builds, caching and flaky-test quarantine with concrete effects on CI time.
- **Senior:** Adds performance budgets and field metrics per route, with checks in pull requests.
- **Senior:** Uses the design system for accessibility and consistency, with automated checks in CI.
- **Staff:** Designs ownership end to end: one team per area, used by reviews, alerts and error triage.
- **Staff:** Plans the framework migration route by route with flags and canaries, and orders platform work by the engineering time it saves.
- **Staff:** Sets SLOs and burn-rate alerts per team so incidents are found before customers report them.
- **Principal:** Sizes and charters the platform team, and decides what it builds, buys or stops supporting.
- **Principal:** Defines the decision process (RFCs, ADRs, deprecation policy) so 25 teams can change shared foundations without a central bottleneck.
- **Principal:** Chooses the few organization-level metrics that show whether the platform is working, and ties the roadmap to them.

## Red flags

- Splitting the repository or adopting microfrontends before fixing build caching and flaky tests
- Performance gates based on one run of one page
- No owning team for alerts, flaky tests or shared code
- A big-bang framework rewrite with a feature freeze
- Platform work prioritized by what the platform team finds interesting rather than by measured pain
- Design-system releases with unannounced breaking changes

## Follow-ups

1. How would you staff and fund the platform team, and how do you show its return?
2. What would you do if a large team refuses to adopt the new build or design system?
3. How do you keep the monorepo usable at 400 engineers?
4. When would you let a team leave the shared platform?
5. How do you handle a performance budget that a product launch needs to exceed?
6. Which of these investments would you cut first if the platform team were halved?
