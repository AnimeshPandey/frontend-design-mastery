# 66 · Dependency Graph Health

> Level: L6 · Part 16 · Builds on: 64, 65

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/66-dependency-graph-health/). Bug cases on this topic: [TDZ Bugs That Only Show in Production](https://frontendcasebook.com/temporal-dead-zone-hooks/), [Feature-Sliced Folders (Static Site Scale)](https://frontendcasebook.com/feature-sliced-folders/).
<!-- casebook:end -->

## The problem

A front-end codebase starts with clean layers: shared utilities at the bottom, then data access, then UI components, then features, then app shells, each importing only from below. A year later a change to one feature breaks a screen in another, builds slow down, and nobody can extract a feature into its own package. Nothing dramatic happened; people added imports. In the demo, 6 new imports a week with 15% of them shortcuts (an import to any module, ignoring the layers because it was the quickest fix, so it may reach up a layer or into another feature) leave 11 layer violations and 57 of 104 modules inside dependency cycles after 52 weeks. A change to a feature module, which at the start reached 0.1 other modules on average, now reaches 10.9.

## How it works

![Diagram: import edges, then rules + metrics, then CI verdict](diagram.svg)

`makeCodebase` builds 104 modules in five layers, with 8 features of 5 modules, and an acyclic set of imports pointing down the layers (inside shared, to earlier modules). `allowed` is the boundary rule: import from a lower layer or within your own layer, but never from another feature. `erode` adds imports week by week, mostly legal and sometimes shortcuts, and `addImport` applies a check: `none`, `layers` (reject what `allowed` forbids, as a lint rule in CI would), or `layers+cycles` (also reject an import that would close a cycle, found with `reaches`). The layer rule alone keeps violations at 0 but still lets 32 modules fall into cycles through legal imports inside a layer; with the cycle check, both stay at 0 and CI rejects 31 of 312 new imports.

Three measurements describe the graph. `modulesInCycles` counts modules that can reach themselves. `blastRadius` counts, for each module, how many modules depend on it directly or not: the mean goes from 8.1 to 56.9 unchecked and only to 29.1 with both checks. `instability` is Robert C. Martin's ratio of outgoing to all dependencies; shared code should sit near 0 and apps at 1, and a rising number in a low layer means it depends on more relative to its dependents, not necessarily on things above it: shared goes from 0.08 to 0.15 even with both checks.

## The code

- [`makeCodebase`, `allowed`, `addImport`, `erode`, `clone`](dependency-graph-health.ts): layers, the boundary rule and a year of new imports
- [`violations`, `modulesInCycles`, `reaches`, `blastRadius`, `instability`](dependency-graph-health.ts): the health measurements a CI job can report

## Run it

```bash
npx tsx chapters/part-16/66-dependency-graph-health/demo.ts
npx vitest run 66-dependency-graph-health
```

<!-- demo-output:start -->
```text
MODEL: 104 modules in 5 layers (shared, data, ui, 8 features of 5 modules, app); 6 new imports a week, 15% of them shortcuts
[1/3] Graph health after a year
state                                imports  layer violations  modules in cycles  mean blast radius  max blast radius  rejected by CI
-----------------------------------  -------  ----------------  -----------------  -----------------  ----------------  --------------
week 0                               250      0                 0                  8.1                75                0
week 52, no check                    538      11                57                 56.9               103               0
week 52, layer rule in CI            527      0                 32                 34.5               103               11
week 52, layer rule + no new cycles  509      0                 0                  29.1               98                31
[2/3] What one change to a feature module can break: modules that depend on it, directly or not
state                                mean over the 40 feature modules
-----------------------------------  --------------------------------
week 0                               0.1
week 52, no check                    10.9
week 52, layer rule in CI            0.5
week 52, layer rule + no new cycles  0.5
[3/3] Mean instability per layer, I = outgoing / (incoming + outgoing): 0 is depended on, 1 only depends
state                                shared  data  ui    feature  app
-----------------------------------  ------  ----  ----  -------  ----
week 0                               0.08    0.48  0.69  0.97     1.00
week 52, no check                    0.19    0.43  0.61  0.91     1.00
week 52, layer rule + no new cycles  0.15    0.42  0.62  0.93     1.00

RESULT: after 52 weeks with no check: 11 layer violations and 57 of 104 modules in cycles; a layer rule plus a cycle check in CI keeps both at 0 and 0.
        the layer rule alone still lets 32 modules fall into cycles; mean blast radius goes 8.1 → 56.9 modules unchecked, 29.1 checked.
        a change to a feature module reaches 10.9 modules on average unchecked against 0.5 checked; CI rejected 31 of 312 new imports.
```
<!-- demo-output:end -->

## Trade-offs

A boundary rule in CI is cheap and stops the worst erosion, but only for the rules someone wrote down: the demo's layer rule still allowed 32 modules into cycles. A cycle check catches what layers miss, at the cost of rejecting some imports that look reasonable to the author, which pushes them to move shared code down a layer, usually the right fix. Rules introduced into an old codebase fail on day one, so teams adopt them with a baseline of known violations that may only shrink (the second challenge). Metrics such as instability and blast radius are better as trends on a dashboard than as hard gates, because a new shared module legitimately raises a number. Tools that read the real import graph (dependency-cruiser, Nx module boundaries, eslint-plugin-boundaries) are more reliable than conventions in a wiki, but each needs the layers named in configuration and kept in step with the folder structure.

**Model limits:** imports are chosen uniformly at random, every shortcut is accepted when unchecked, and module sizes and build times are ignored. Real imports cluster around a few busy modules, which the model does not reproduce, and some cycles (type-only imports) are harmless at runtime.

## How it's done in production

- [dependency-cruiser](https://github.com/sverweij/dependency-cruiser): rules for forbidden, required and circular dependencies, with a known-violations baseline
- [Nx: enforce module boundaries](https://nx.dev/docs/features/enforce-module-boundaries): tags on projects and a lint rule that rejects imports the tag constraints forbid
- [eslint-plugin-boundaries](https://github.com/javierbrea/eslint-plugin-boundaries): element types and allowed imports between them, checked by ESLint
- [madge](https://github.com/pahen/madge): finding circular dependencies and drawing the module graph
- [Wikipedia: Tarjan's strongly connected components algorithm](https://en.wikipedia.org/wiki/Tarjan%27s_strongly_connected_components_algorithm): every strongly connected component (each group of modules caught in cycles) in one linear pass
- [Wikipedia: software package metrics](https://en.wikipedia.org/wiki/Software_package_metrics): afferent and efferent coupling, instability and abstractness

## Interview angle

1. How do you stop a front-end codebase's architecture from eroding? *Hint:* Encode the layers as rules that run in CI: with a layer rule and a cycle check, 0 violations and 0 cycles after a year against 11 and 57 without. *Follow-up:* Who owns the rules when the layers change?
2. Why is a layer rule alone not enough? *Hint:* Legal imports inside one layer can still form cycles: 32 modules ended up in cycles with only the layer rule. *Follow-up:* Are all cycles harmful?
3. What is blast radius and why track it? *Hint:* The number of modules that depend on a module, directly or not; it is how much a change can break and how much CI has to rebuild. *Follow-up:* How would you lower it for one module?
4. What does the instability metric tell you about a module? *Hint:* Outgoing over all dependencies: near 0 means many depend on it and it depends on little, which is where shared code should be. *Follow-up:* What does it mean when a shared module's instability rises?
5. How do you introduce boundary rules into a codebase that already breaks them? *Hint:* Record today's violations as a baseline, fail CI only on new ones, and let the baseline shrink as people fix old ones. *Follow-up:* How do you stop the baseline from being ignored forever?
6. How would you find every module caught in a dependency cycle in a large codebase quickly? *Hint:* Tarjan's algorithm finds all strongly connected components in one linear pass, instead of one search per module. *Follow-up:* How would you pick which import to cut first?
7. Two features need the same component. Where should it go? *Hint:* Move it down into a shared layer both may import, rather than letting one feature import the other. *Follow-up:* When should it stay duplicated instead?
8. How do these rules relate to splitting the app into packages or microfrontends? *Hint:* Clean boundaries and no cycles are the precondition: a feature with no inbound imports from other features can be extracted. *Follow-up:* What would you measure before extracting one?

## Red flags

- Layer rules that live in a wiki page rather than in CI
- Turning on strict boundary rules in an old codebase with no baseline, then disabling them a week later
- Fixing a cross-feature import by copying the target module into the importing feature
- Ignoring cycles because the bundler still builds
- Shared modules that import from features or the app shell

## Challenges

1. **`stronglyConnected`**: Tarjan's algorithm without recursion: return every group of modules that import each other in a cycle, in one linear pass, and survive a 100,000-module cycle that would overflow the call stack.
2. **`ratchet`**: a known-violations baseline: the first run records the current violations, later runs fail only on violations not in it, and the baseline drops entries as they are fixed and never grows.

```bash
npx vitest run --config vitest.challenges.config.ts 66-dependency-graph-health
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-16/66-dependency-graph-health).

## Go further

- [Chapter 64](../64-module-graph-and-tree-shaking/) (module graph and tree shaking): the same graph seen by the bundler
- [Chapter 65](../65-monorepo-and-build-caching/) (monorepo and build caching): blast radius as rebuild cost
- [Chapter 67](../67-migration-strategies/) (migration strategies): moving code safely once boundaries exist
- [Chapter 37](../../part-10/37-module-federation-tradeoffs/) (module federation trade-offs): what extraction into separate builds costs
- [Wikipedia: software package metrics](https://en.wikipedia.org/wiki/Software_package_metrics): where instability and abstractness come from
