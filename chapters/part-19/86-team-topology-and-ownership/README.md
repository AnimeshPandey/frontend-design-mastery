# 86 · Team Topology and Ownership

> Level: L6 · Part 19 · Builds on: 66, 65

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/86-team-topology-and-ownership/).
<!-- casebook:end -->

## The problem

A front-end group of four teams is organised by layer: a UI components team, a state and data team, a pages and routing team and an API clients team. It looked tidy on the org chart. In practice most changes touch more than one layer (adding a field to checkout touches a component, a store, a page and an API client), so 78% of pull requests need reviews from two or more teams, every team is involved in about half of all changes, and lead times stretch while people wait for each other. Nobody can say which team owns checkout.

## How it works

![Diagram: commit and PR history, then co-change clustering, then team boundaries](diagram.svg)

`history` generates 2,000 pull requests over 28 modules: 6 product areas (checkout, search, catalog, account, analytics, content) times 4 layers, plus 4 shared modules (design system, HTTP client, router, i18n). Most pull requests touch one to three layers of one product area; each also has a 12% chance of touching one more random module, usually in another area, and a 15% chance of touching a shared module. `crossTeam` counts the pull requests that need more than one team and prices lead time at 1 day plus 1.5 days per extra team (illustrative). With `byLayer` ownership, 78% cross teams, at 2.04 teams per pull request and 2.56 days.

`coChange` measures how often two modules change in the same pull request (the Jaccard index: changes to both over changes to either), and `cluster` merges modules by average-linkage clustering until no pair of groups is similar enough. It recovers the 6 product areas exactly, and leaves the 4 shared modules alone because they change with everything and with nothing in particular. `ownershipFromClusters` gives each cluster to a stream-aligned team and the shared modules to a platform team: 25% of pull requests cross teams, at 1.40 days. When the platform team ships shared modules as versioned releases that product teams upgrade, instead of product teams editing them in place, `viaReleases` drops those edits from product pull requests and 9% still cross teams, at 1.14 days.

## The code

- [`DOMAINS`, `LAYERS`, `SHARED`, `MODULES`, `history`](team-topology-and-ownership.ts): the modules and a synthetic pull-request log
- [`byLayer`, `crossTeam`](team-topology-and-ownership.ts): ownership by layer and how often changes need several teams
- [`coChange`, `cluster`, `ownershipFromClusters`](team-topology-and-ownership.ts): clustering modules by co-change into team boundaries
- [`viaReleases`](team-topology-and-ownership.ts): the platform team's modules consumed as versioned releases

## Run it

```bash
npx tsx chapters/part-19/86-team-topology-and-ownership/demo.ts
npx vitest run 86-team-topology-and-ownership
```

<!-- demo-output:start -->
```text
MODEL: 2000 pull requests over 28 front-end modules (6 product areas x 4 layers + 4 shared modules)
[1/3] Teams by layer: components, state and data, pages and routing, API clients
team               modules owned  pull requests that need this team
-----------------  -------------  ---------------------------------
UI components      7              52%
state and data     7              52%
pages and routing  8              53%
API clients        6              47%
[2/3] Clusters found from which modules change together
cluster            modules
-----------------  ---------------------------------------------------------------------
cluster 1          account/api, account/components, account/pages, account/state
cluster 2          analytics/api, analytics/components, analytics/pages, analytics/state
cluster 3          catalog/api, catalog/components, catalog/pages, catalog/state
cluster 4          checkout/api, checkout/components, checkout/pages, checkout/state
cluster 5          content/api, content/components, content/pages, content/state
platform (shared)  design-system
platform (shared)  http-client
platform (shared)  i18n
platform (shared)  router
cluster 6          search/api, search/components, search/pages, search/state
[3/3] Pull requests that need more than one team
ownership                                                          teams  pull requests touching 2+ teams  teams per pull request  lead time (1 day + 1.5 per extra team)
-----------------------------------------------------------------  -----  -------------------------------  ----------------------  --------------------------------------
by layer                                                           4      78%                              2.04                    2.56 days
by co-change cluster, shared modules to a platform team            7      25%                              1.27                    1.40 days
same, and the platform ships shared modules as versioned releases  7      9%                               1.09                    1.14 days

RESULT: owned by layer, 78% of 2000 pull requests touch 2 or more teams; re-sliced by co-change clusters, 25% do, and mean lead time falls from 2.56 to 1.40 days.
        clustering found 6 product-area clusters and 4 shared modules that change with everything; when the platform team ships those as versioned releases, 9% of pull requests still cross teams.
```
<!-- demo-output:end -->

## Trade-offs

Teams aligned to product areas own a change from end to end, which cuts hand-offs, but each team needs skills across every layer, and consistency across areas (accessibility, performance, design) must come from a platform team, shared tooling and guilds instead of from one layer team. Co-change history shows where the boundaries already are, not where they should be: a module that changes with everything may be a hidden shared dependency worth extracting, or a sign of a design problem. Versioned releases of shared modules decouple teams but add release work and version skew, so they suit stable shared code; fast-moving shared code may need a temporary collaboration mode instead. Re-organising teams is a one-way door (chapter 84): measure the cross-team rate first, move ownership in small steps, and keep code ownership files in sync with the org chart.

**Model limits:** product-area shares and touch probabilities are fixed, every module is equally large, lead time grows linearly with the number of teams, clustering uses one similarity threshold, and team capacity, skills and people moving between teams are ignored.

## How it's done in production

- [Team Topologies: key concepts](https://teamtopologies.com/key-concepts) and [Martin Fowler: Team Topologies](https://martinfowler.com/bliki/TeamTopologies.html): stream-aligned and platform teams and their interaction modes
- [Melvin Conway: Conway's law](https://www.melconway.com/Home/Conways_Law.html) and [Martin Fowler: Conway's law](https://martinfowler.com/bliki/ConwaysLaw.html): systems mirror the communication structure of the teams that build them
- [GitHub: code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners): encoding ownership so reviews are requested automatically
- [code-maat](https://github.com/adamtornhill/code-maat): mining version control for coupling and co-change
- [Jaccard index](https://en.wikipedia.org/wiki/Jaccard_index) and [hierarchical clustering](https://en.wikipedia.org/wiki/Hierarchical_clustering): the similarity measure and the clustering method used here

## Interview angle

1. Why does ownership by layer slow a front-end group down? *Hint:* Most features touch more than one of components, state, pages and API clients, so 78% of pull requests here needed two or more teams. *Follow-up:* When does a layer team make sense?
2. How would you find better team boundaries from data? *Hint:* Mine version control for modules that change together and cluster them; here clustering recovered all 6 product areas and cut cross-team changes to 25%. *Follow-up:* What can co-change data not tell you?
3. What should a platform team own, and how should others consume it? *Hint:* Code that changes with everything, such as the design system or HTTP client, consumed as versioned releases: cross-team changes fell from 25% to 9%. *Follow-up:* What does version skew cost the platform team?
4. How does Conway's law show up in a front-end codebase? *Hint:* Module boundaries and APIs end up matching team boundaries, so layer teams produce layer-shaped code with chatty interfaces between layers. *Follow-up:* How would you use that deliberately?
5. How would you reorganise teams without stopping delivery? *Hint:* Measure the cross-team rate, move ownership one product area at a time, update code owners, and check that the rate falls. *Follow-up:* How do you handle people who lose ownership of code they built?
6. How do you keep consistency across stream-aligned teams? *Hint:* A platform team with shared components, lint rules and budgets enforced in CI, plus guilds for practices, rather than central approval of every change. *Follow-up:* Which checks would you make blocking?
7. How would you enforce team boundaries in code? *Hint:* Declare allowed team interactions and check imports across ownership boundaries in CI (chapter 66), with code owners for review. *Follow-up:* What do you do about a legitimate new dependency?
8. How do you measure cognitive load on a team? *Hint:* Count the modules, product areas and on-call surfaces each team owns, and track how often their work needs another team. *Follow-up:* What would make you split a team?

## Red flags

- Teams named after layers or technologies for a product-facing codebase
- Code owners files that no longer match the org chart
- Shared modules edited in place by every team
- Reorganisations decided without measuring cross-team changes
- No owner for a module that still ships to users

## Challenges

1. **`rebalance`**: improve ownership by swapping modules between teams, taking the swap that removes the most cross-team pull requests each step, and stopping when none helps, even if a better arrangement needs two coordinated swaps.
2. **`teamApiViolations`**: list imports that cross team boundaries without a declared team interaction, plus imports of modules no team owns.

```bash
npx vitest run --config vitest.challenges.config.ts 86-team-topology-and-ownership
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-19/86-team-topology-and-ownership).

## Go further

- [Chapter 66](../../part-16/66-dependency-graph-health/) (dependency graph health): enforcing boundaries between modules
- [Chapter 65](../../part-16/65-monorepo-and-build-caching/) (monorepo and build caching): building only the packages a change can reach in a shared repository
- [Chapter 84](../84-decision-frameworks-and-adrs/) (decision frameworks and ADRs): a decision that affects more than one team, such as a reorganisation, is a one-way door
- [Architecture kit](../../../architecture-kit/): the review checklist's questions on ownership
