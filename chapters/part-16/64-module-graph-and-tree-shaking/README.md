# 64 · Module Graph and Tree Shaking

> Level: L5 · Part 16 · Builds on: 17, 37

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/64-module-graph-and-tree-shaking/). Bug cases on this topic: [Bundle Analyzer: Find the Chunk](https://frontendcasebook.com/bundle-analyzer-chunk/), [sideEffects: false and Tree Shaking](https://frontendcasebook.com/tree-shaking-side-effects/).
<!-- casebook:end -->

## The problem

A product page imports one `Button` from the team's design-system package and the bundle grows by almost half a megabyte. The package exposes its 40 components through one index file that re-exports everything, a barrel, and the bundler cannot prove that evaluating the other 39 files has no effect, so it keeps them: 480.3 KB of library code for a 12.0 KB component. The same graph causes two quieter failures. A package that ships separate ESM and CommonJS builds gets loaded twice when the app imports it and an older dependency requires it, so the app's theme is invisible to the dependency. And a package that declares `sideEffects: false` to fix the first problem can silently drop the file that defines its custom element.

## How it works

![Diagram](diagram.svg)

`bundle` walks the import graph from the entry. Every module it reaches is parsed; a module is bundled only when it is the entry, when it may have side effects, or when one of its own exports is used. Re-exports forward the used names (`Button`) to the file that declares them, so a barrel itself contributes nothing when its package declares `sideEffects: false`. `makeLibrary` builds the 40-component package with the `sideEffects` field set to `true` (the default when the field is absent), `false`, or a list of files that do have side effects. With the field absent, importing `Button` through the barrel bundles 41 modules and 480.3 KB; with `sideEffects: false` it bundles 1 module and 12.0 KB, the same as a direct import of `ui/button`. The bundler still reaches all 41 modules through the barrel against 1 for the direct import, which is why barrels slow builds, tests and unbundled dev servers even when the output is small.

`resolveEntry` follows a package's `exports` conditions in object order, and `instances` counts how many distinct files hold the package's state once wrappers are followed. A dual package with `import` and `require` entries runs 2 copies; an ESM wrapper that re-exports the CommonJS build, or an ESM-only package loaded through `require(esm)`, runs 1.

## The code

- [`bundle`, `makeLibrary`, `app`](module-graph-and-tree-shaking.ts): reachability and inclusion over a module graph with `sideEffects` flags
- [`resolveEntry`, `instances`](module-graph-and-tree-shaking.ts): conditional exports and the dual-package hazard

## Run it

```bash
npx tsx chapters/part-16/64-module-graph-and-tree-shaking/demo.ts
npx vitest run 64-module-graph-and-tree-shaking
```

<!-- demo-output:start -->
```text
MODEL: a 40-component UI library, 12.0 KB per component, re-exported from one index (a barrel)
[1/3] The app uses one component
import                              sideEffects  modules reached  modules bundled  library code bundled
----------------------------------  -----------  ---------------  ---------------  --------------------
import { Button } from "ui"         not set      41               41               480.3 KB
import { Button } from "ui"         false        41               1                12.0 KB
import { Button } from "ui/button"  not set      1                1                12.0 KB
[2/3] The app also runs import "ui/register", which defines a custom element
sideEffects      custom element defined  library code bundled
---------------  ----------------------  --------------------
not set          yes                     481.8 KB
false            no                      12.0 KB
["ui/register"]  yes                     13.5 KB
[3/3] A state library loaded by the app (import) and by a dependency (require)
package shape                                  copies of the state  app's theme seen by the dependency
---------------------------------------------  -------------------  ----------------------------------
dual: import → index.mjs, require → index.cjs  2                    no
ESM wrapper re-exporting index.cjs             1                    yes
ESM only (require(esm) loads it)               1                    yes

RESULT: a barrel import of one component bundles 480.3 KB; sideEffects: false gives 12.0 KB, a direct import 12.0 KB.
        the barrel still makes the bundler reach 41 modules against 1; sideEffects: false drops the custom element unless ui/register is listed;
        a dual ESM/CJS package loaded both ways runs 2 copies of its state, a wrapper or ESM-only package 1.
```
<!-- demo-output:end -->

## Trade-offs

Direct imports (`ui/button`) are the most reliable: no bundler setting is needed and nothing extra is parsed, but they couple callers to the package's file layout, so the package must treat those paths as public API. A barrel with `sideEffects: false` keeps one import path and a small bundle, but the claim is a promise the package author must keep: any file that registers a custom element, patches a global or imports CSS has to be listed, or production can silently lose it, often while development still works. Bundler-side rewrites such as Next.js `optimizePackageImports` turn barrel imports into direct ones for listed packages without changing the library. For the dual-package hazard, an ESM wrapper over the CommonJS build keeps one copy of state at the cost of CommonJS-shaped exports; going ESM-only is simplest now that `require(esm)` is stable in current Node, but older consumers break.

**Model limits:** whole modules are kept or dropped, with no statement-level shaking inside a kept file (the second challenge adds it); sizes are fixed bytes before minification and compression; one entry point and no dynamic `import()`. Real bundlers also analyse property access and `/*#__PURE__*/` call annotations, so their results vary between bundlers and versions.

## How it's done in production

- [webpack: tree shaking](https://webpack.js.org/guides/tree-shaking/): the `sideEffects` field, `/*#__PURE__*/` annotations and why CSS imports must be listed
- [Rollup: `treeshake` options](https://rollupjs.org/configuration-options/#treeshake): `moduleSideEffects`, `annotations` and how aggressive the defaults are
- [esbuild: ignore annotations](https://esbuild.github.io/api/#ignore-annotations): how esbuild uses `sideEffects` and pure comments, and what breaks when a package gets them wrong
- [Vercel: how we optimized package imports in Next.js](https://vercel.com/blog/how-we-optimized-package-imports-in-next-js): measured build and cold-start cost of barrel files in large icon and component packages
- [Next.js: `optimizePackageImports`](https://nextjs.org/docs/app/api-reference/config/next-config-js/optimizePackageImports): rewriting barrel imports into direct ones at build time
- [Node.js: publishing a package, the dual-package hazard](https://nodejs.org/en/learn/modules/publishing-a-package#the-dual-package-hazard) and [loading ECMAScript modules using `require()`](https://nodejs.org/api/modules.html#loading-ecmascript-modules-using-require): why two builds become two instances, and the ESM-only way out

## Interview angle

1. Why does importing one component from a design-system package add hundreds of kilobytes? *Hint:* The barrel re-exports every file and, without a sideEffects declaration, the bundler keeps each one it cannot prove side-effect free: 480.3 KB for a 12.0 KB component in the demo. *Follow-up:* How would you find which package is responsible?
2. What does `"sideEffects": false` in package.json actually promise? *Hint:* That evaluating any file in the package has no observable effect, so files whose exports are unused can be dropped entirely. *Follow-up:* Who is responsible when that promise is wrong?
3. What breaks when a package declares sideEffects false but has a registration file? *Hint:* A bare `import "ui/register"` is dropped, so the custom element is never defined; list that file in the sideEffects array instead. *Follow-up:* Why can it still work in development?
4. If tree shaking makes the bundle small, why are barrel files still a problem? *Hint:* The bundler, test runner and unbundled dev server still reach every re-exported module: 41 against 1 in the demo. *Follow-up:* How would you measure that cost in CI?
5. What is the dual-package hazard? *Hint:* A package with separate ESM and CommonJS entries is loaded twice when one consumer imports it and another requires it, so singletons and instanceof checks split. *Follow-up:* How do you detect it in a running app?
6. How would you publish a library so it has neither problem? *Hint:* Use an exports map with one stateful build, an accurate sideEffects list, and direct subpath exports for each component. *Follow-up:* Which of those changes is a breaking change for consumers?
7. What do `/*#__PURE__*/` annotations do? *Hint:* They tell the bundler and minifier a call has no side effects, so it can be dropped when its result is unused, which they often cannot prove on their own. *Follow-up:* What happens if an annotated call does have an effect?
8. How should a large codebase enforce good import hygiene? *Hint:* Lint rules banning barrel imports of heavy packages, bundle-size budgets per route, and a CI check on module counts per entry. *Follow-up:* When is a barrel acceptable?

## Red flags

- Adding `"sideEffects": false` to a package without auditing for CSS imports and registration files
- Internal barrels inside an application, re-exporting every feature folder
- Publishing separate ESM and CommonJS builds that each hold module-level state
- Judging tree shaking by the development build or by bundle size alone, ignoring modules parsed
- Blaming the bundler for a large chunk without reading its module graph

## Challenges

1. **`evaluationOrder`**: the order in which ES modules evaluate (dependencies first, depth-first, in import order) and the list of imports that close a cycle, where the importer can see a binding that is not initialized yet.
2. **`shake`**: statement-level tree shaking inside one module: keep every statement with side effects and every declaration that a used export or a kept statement needs, treating annotated calls as pure.

```bash
npx vitest run --config vitest.challenges.config.ts 64-module-graph-and-tree-shaking
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-16/64-module-graph-and-tree-shaking).

## Go further

- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): deciding which modules load later, after deciding which load at all
- [Chapter 37](../../part-10/37-module-federation-tradeoffs/) (module federation trade-offs): sharing modules across separately built apps, where duplicate instances return
- [Chapter 65](../65-monorepo-and-build-caching/) (monorepo and build caching): the same graph, used to decide what to rebuild
- [Chapter 66](../66-dependency-graph-health/) (dependency graph health): cycles and layer rules across a whole codebase
- [webpack: tree shaking](https://webpack.js.org/guides/tree-shaking/): the canonical explanation of how sideEffects and usedExports combine
