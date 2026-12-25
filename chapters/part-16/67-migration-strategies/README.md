# 67 · Migration Strategies

> Level: L6 · Part 16 · Builds on: 50, 65

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/67-migration-strategies/). Bug cases on this topic: [ESLint Flat Config Migration](https://frontendcasebook.com/eslint-flat-config/), [strict: true Gradually](https://frontendcasebook.com/typescript-strict-gradual/).
<!-- casebook:end -->

## The problem

A team must move a 200-route front end from an old framework to a new one over 12 sprints. The obvious plan is a rewrite on a long-lived branch, released when it is finished. Users see nothing for 12 sprints, the business pays for two front ends with no return, and on release day every regression the rewrite introduced reaches users at once: in the demo, 11 regressed routes carrying 4.2% of traffic, and in 5% of simulated migrations more than 22.5% of traffic. The only rollback is reverting all 200 routes, which also throws away everything that worked. A rewrite that fails here fails after the whole budget is spent.

## How it works

![Diagram: old app, then proxy + flags, then new app](diagram.svg)

The strangler fig pattern puts a routing layer (a reverse proxy, an edge rule or the old app's router) in front of both apps and moves routes one at a time, each behind a flag. `makeRoutes` builds 200 routes with Zipf-shaped traffic, where a few routes carry most of the visits, and gives each an 8% chance of a regression once migrated (11 of 200 in the demo). `sprintOf` decides when each route goes live for a `Strategy`: big bang, routes in listed order, or busiest routes first. `simulate` reports when the first route goes live, the traffic share on the new app after each sprint, how many routes are in flight, the largest share of traffic that hits regressions in one release, and how many routes a rollback reverts.

The strangler puts its first route live at sprint 1 with 17 routes in flight instead of 200, and a rollback is one route's flag. Order matters: busiest-first moves 76.9% of traffic by sprint 3 against 15.8% in listed order, so most of the value arrives early, but it also puts the riskiest routes first. A canary covers that: each route starts at 5% of its traffic (`canary`), which cuts the worst simultaneous exposure from 1.7% to 0.1%, and to 1.0% at the 95th percentile across 500 migrations.

**Navigation across the seam.** The third comparison asks what users feel while both apps run. `sections` puts each of the 200 routes in one of 10 sections at random (think account, search, checkout), and `pageLoadShare` assumes 8 in 10 next pages are in the same section and the rest anywhere on the site, both weighted by traffic. A navigation between an old route and a new one leaves the app, so it is a full page load ([Next.js multi-zones](https://nextjs.org/docs/app/guides/multi-zones#linking-between-zones) calls it a hard navigation), and `seams` charges each one 600 ms. The section rate and the cost are the model's assumptions. Listed order made 23.1% of navigations full page loads on average over the 12 sprints, 39.1% in its worst sprint. Busiest routes first did little better, 18.4% and 36.8%: the busiest routes sit in every section, so its first sprints leave almost every section split between the two apps. Moving one section at a time, busiest section first, never has more than one section split, and it cut that to 7.6% and 12.8%, 45 s of extra waiting per 1,000 navigations instead of 110 s, while still moving 70.5% of traffic on average against 86.5%. Quietest section first crossed about as rarely, 8.0%, but moved only 45.6%. Moving routes with their section decides how often users cross; the order of the sections decides how soon the value arrives.

## The code

- [`makeRoutes`, `Strategy`, `sprintOf`](migration-strategies.ts): routes, traffic and when each goes live
- [`simulate`, `Outcome`](migration-strategies.ts): value delivered, routes in flight, exposure to regressions and rollback size
- [`sections`, `SLICES`, `pageLoadShare`, `seams`](migration-strategies.ts): sections of the site, ways to slice the migration, and how many navigations cross between the apps

## Run it

```bash
npx tsx chapters/part-16/67-migration-strategies/demo.ts
npx vitest run 67-migration-strategies
```

<!-- demo-output:start -->
```text
MODEL: 200 routes with Zipf-shaped traffic, 12 sprints of 17 routes; 11 migrated routes have a regression (4.2% of traffic)
[1/3] One migration
strategy                             first route live  traffic moved by sprint 3  mean traffic moved  routes in flight  worst traffic hitting regressions at once  routes per rollback
-----------------------------------  ----------------  -------------------------  ------------------  ----------------  -----------------------------------------  -------------------
big bang, everything at sprint 12    sprint 12         0.0%                       8.3%                200               4.2%                                       200
strangler, routes in listed order    sprint 1          15.8%                      48.4%               17                1.7%                                       1
strangler, busiest routes first      sprint 1          76.9%                      86.5%               17                1.7%                                       1
strangler, busiest first, 5% canary  sprint 1          76.9%                      86.5%               17                0.1%                                       1
[2/3] 500 migrations with different regressions: worst traffic hitting regressions at once
strategy                             median  95th percentile
-----------------------------------  ------  ---------------
big bang, everything at sprint 12    6.0%    22.5%
strangler, routes in listed order    2.2%    17.2%
strangler, busiest routes first      2.6%    19.4%
strangler, busiest first, 5% canary  0.1%    1.0%
[3/3] Navigations that cross between the apps, each a full page load: 10 sections, 8 in 10 next pages in the same section, 600 ms per page load
slicing                                        mean traffic moved  navigations crossing (mean)  navigations crossing (worst sprint)  extra wait per 1,000 navigations
---------------------------------------------  ------------------  ---------------------------  -----------------------------------  --------------------------------
big bang, everything in the last sprint        8.3%                0.0%                         0.0%                                 0 s
strangler, routes in listed order              48.4%               23.1%                        39.1%                                139 s
strangler, busiest routes first                86.5%               18.4%                        36.8%                                110 s
strangler, by section, busiest section first   70.5%               7.6%                         12.8%                                45 s
strangler, by section, quietest section first  45.6%               8.0%                         13.6%                                48 s

RESULT: 200 routes over 12 sprints: big bang puts its first route live at sprint 12 and ships all 11 regressions at once (4.2% of traffic); the strangler goes live at sprint 1 with 17 routes in flight.
        busiest-first moves 76.9% of traffic by sprint 3 against 15.8% in listed order; a 5% canary cuts its worst exposure from 1.7% to 0.1%.
        rolling back a regression is 1 route's flag instead of reverting all 200; across 500 migrations the 95th-percentile worst exposure is 22.5% for big bang, 1.0% with the canary.
        full page loads between apps: listed order 23.1% of navigations, busiest routes first 18.4% (36.8% in its worst sprint), busiest section first 7.6% (12.8%) while still moving 70.5% of traffic on average against 86.5%.
```
<!-- demo-output:end -->

## Trade-offs

A strangler migration delivers value from the first sprint and keeps each failure small, but it runs two apps side by side for the whole migration: shared login, navigation, styles and analytics must work across both, and a full page load at every boundary between old and new routes costs users time. Those seams are real work and are the main reason to keep the migration short. Busiest-first returns value soonest and takes the most traffic off the old app per sprint, but it starts with the routes where a regression hurts most, so it needs canaries and good error tracking from day one; easiest-first builds confidence and tooling on routes nobody notices. Big bang is still right when the old and new apps cannot share a session or a URL space, or when the app is small enough to finish in a couple of sprints. Branch by abstraction does the same thing inside one codebase: put an interface in front of the old implementation and switch callers over one at a time.

Slice by what users do together, not route by route. A section moved whole keeps most navigations inside one app; busiest routes first moves the most traffic soonest but leaves users crossing between apps on nearly one navigation in five. Finish one section before starting the next, take the busiest sections first for value, and accept that a section too big for one sprint stays split, with its crossings, until it is done.

**Model limits:** every route costs the same effort, regressions are independent and found as soon as they ship, and the canary share is fixed rather than ramped. Shared pieces that must move before the routes that need them (layouts, sign-in) are left to the first challenge, and the cost of running two apps is not counted. The navigation comparison puts routes in sections at random, gives every section the same 8-in-10 chance of staying inside it, knows the sections exactly, charges every crossing the same 600 ms and counts nothing that would make a crossing cheaper.

## How it's done in production

- Martin Fowler, [Strangler fig application](https://martinfowler.com/bliki/StranglerFigApplication.html) and [Branch by abstraction](https://martinfowler.com/bliki/BranchByAbstraction.html): the two incremental patterns; Fowler named the first, Paul Hammant the second
- Ian Cartwright, Rob Horn and James Lewis, [Patterns of legacy displacement](https://martinfowler.com/articles/patterns-legacy-displacement/): transitional architecture, event interception and how to choose slices
- [Microsoft Azure Architecture Center: strangler fig pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig): the routing facade and when the pattern does not fit
- [Next.js: multi-zones](https://nextjs.org/docs/app/guides/multi-zones): serving one domain from several apps by path, and routing a path by feature flag during a migration
- [Google SRE workbook: canarying releases](https://sre.google/workbook/canarying-releases/): canary size, duration and the metrics that decide promotion or rollback
- Joel Spolsky, [Things you should never do, part I](https://www.joelonsoftware.com/2000/04/06/things-you-should-never-do-part-i/): the classic case against the full rewrite

## Interview angle

1. You need to move a large front end to a new framework. How do you plan it? *Hint:* Route by route behind a routing layer and flags: first value at sprint 1 instead of 12, and at most 17 routes in flight instead of 200. *Follow-up:* What has to exist before the first route moves?
2. What is wrong with a big-bang rewrite? *Hint:* No value until the end, and every regression lands at once with a rollback that reverts everything: 4.2% of traffic hit at once in the demo, 22.5% at the 95th percentile. *Follow-up:* When would you still choose it?
3. In which order would you migrate the routes? *Hint:* Busiest-first moves 76.9% of traffic by sprint 3 against 15.8% in listed order, but starts with the riskiest routes. *Follow-up:* Why might you start with an unimportant route anyway?
4. How do you limit the damage when a migrated route has a regression? *Hint:* Release each route to a small canary first and promote on error rate: 5% cut the worst exposure from 1.7% to 0.1%. *Follow-up:* What metrics decide the promotion?
5. What does the seam between the old and new apps cost users? *Hint:* Every navigation between them is a full page load: at a model 600 ms each, listed order added 139 s per 1,000 navigations and moving by section 45 s; one domain keeps cookies, and with them sign-in, shared. *Follow-up:* How would you measure what a crossing really costs?
6. How do you handle shared pieces such as layouts that many routes need? *Hint:* Move them first, in dependency order, and weigh each by the traffic it unblocks. *Follow-up:* What if a shared piece is too big for one sprint?
7. How do you choose which routes go into each slice? *Hint:* Whole sections: busiest routes first made 18.4% of navigations full page loads (36.8% in its worst sprint), busiest section first 7.6% while still moving 70.5% of traffic on average. *Follow-up:* Where would the sections come from in a real app?
8. What is branch by abstraction and when does it fit better than a proxy? *Hint:* An interface in front of the old implementation inside one codebase, switching callers over one at a time. *Follow-up:* What does it cost while both implementations exist?

## Red flags

- A rewrite on a long-lived branch with a single release date
- Migrating without a way to send one route back to the old app
- Moving routes without error tracking and performance numbers for both apps
- A migration with no end date, leaving two apps and their flags in production for years
- Leaving the old app's routes and flags in place after the new ones are fully live

## Challenges

1. **`orderedPlan`**: plan shared pieces and routes into sprints: a task goes no earlier than the tasks it depends on, each sprint stays within its capacity, and tasks are picked by traffic delivered or unblocked per unit of effort.
2. **`createRamp`**: a per-route traffic ramp through 1%, 5%, 25% and 100%: after enough requests at a stage it advances if the error rate is within the limit and rolls the route back to 0% otherwise.

```bash
npx vitest run --config vitest.challenges.config.ts 67-migration-strategies
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-16/67-migration-strategies).

## Go further

- [Chapter 50](../../part-14/50-feature-flags-and-rollouts/) (feature flags and rollouts): the flags and ramps each migrated route rides on
- [Chapter 65](../65-monorepo-and-build-caching/) (monorepo and build caching): building and testing two apps side by side without doubling CI time
- [Chapter 66](../66-dependency-graph-health/) (dependency graph health): the boundaries that make slicing by route possible
- [Chapter 49](../../part-14/49-deployment-skew-and-versioning/) (deployment skew and versioning): what happens when old and new code meet in one session
- Martin Fowler, [Strangler fig application](https://martinfowler.com/bliki/StranglerFigApplication.html): his 2024 rewrite of the 2004 post that named the pattern, with a link to the original
