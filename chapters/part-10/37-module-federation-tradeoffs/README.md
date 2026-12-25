# 37 · Module Federation Tradeoffs

> Level: L5 · Part 10 · Builds on: 17

> Shared dep byte cost vs isolation.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/37-module-federation-tradeoffs/). Bug cases on this topic: [When Micro-Frontends Stop Sharing a Design System](https://frontendcasebook.com/micro-frontend-boundary-drift/), [Module Federation Boundaries](https://frontendcasebook.com/module-federation-boundary/).
<!-- casebook:end -->

## The problem

Module federation lets separately built and deployed applications load each other's code at runtime. Teams can ship independently, but the host and its remotes now share a runtime contract: the same React instance, compatible versions of shared libraries, and a way to fail without taking the page down. Without discipline you get duplicated framework bytes, version skew, and a single broken remote that blanks the page.

## How it works

![Diagram: host, then remote, then shared](diagram.svg)

`createFederationModel()` registers a host and remotes with their dependencies as `Package`s, each with a name, size and version. `bundleBytes('shared')` counts a dependency once when versions match, while `'isolated'` counts it per remote and lists the duplicates. `loadRemote(name)` reports whether the host stayed up and whether the remote loaded, returning an error such as `remote-unavailable` when a remote is down. In the demo, shared mode gives 290,000 bytes against 390,000 isolated; the admin remote's React 18.3.0 still counts as a second copy, because the model shares only exact version matches. A down checkout remote leaves the host up with the admin remote still loading.

The third comparison prices loading the remotes. A page shows two remotes of 60 KB and 80 KB beside a 150 KB host that carries React, and `links` draws 10,000 loads with round trips from 50 ms up and between 2 and 12 ms per KB. Built as one app with route chunks, the page needed 4 requests and 290 KB and loaded in 3064 ms p75. With federation the host finds its remotes at runtime: it loads, then fetches each 10 KB remote entry, then each module, two more round trips in a chain, for 3551 ms p75. Writing the entries and modules into the HTML as preloads, which needs the server to know the page's remotes, removed the chain and gave 3258 ms; the 20 KB of entries remain. When one remote shipped its own copy of React because the host's React did not satisfy the remote's required version, the page grew to 410 KB and 4503 ms, and two Reacts on one page also break shared hooks and context.

## The code

- [`createFederationModel`](module-federation-tradeoffs.ts)

## Run it

```bash
npx tsx chapters/part-10/37-module-federation-tradeoffs/demo.ts
npx vitest run 37-module-federation-tradeoffs
```

<!-- demo-output:start -->
```text
SIMULATION: host+remote — shared singleton vs duplicate bytes
[1/3] Bundle cost
mode      totalBytes  shared  duplicated
--------  ----------  ------  -----------
shared    290000      react   react
isolated  390000      -       react,react
[2/3] Failure isolation
remote          hostUp  loaded  error
--------------  ------  ------  ------------------
checkout(down)  true    false   remote-unavailable
admin(up)       true    true    -
[3/3] A page with two remotes, 10,000 loads on mixed networks: how the remotes arrive
composition                                              requests  KB   load p75 ms
-------------------------------------------------------  --------  ---  -----------
one build, route chunks                                  4         290  3064
federation, remotes found at runtime                     6         310  3551
federation, entries and modules preloaded from the HTML  6         310  3258
found at runtime, one remote ships its own React         6         410  4503

RESULT: shared 290000B vs isolated 390000B; remote fail hostUp=true.
        Federation trades deploy independence for shared-dep coupling.
        load p75: one build 3064 ms; runtime remotes 3551 ms; preloaded 3258 ms; a second React 4503 ms and 410 KB.
```
<!-- demo-output:end -->

## Trade-offs

Federation buys independent deploys and team autonomy, but pays with runtime coupling: shared singletons such as React must agree, version ranges must be managed, and a remote is code you load and run at runtime, so you must trust it. It also complicates SSR, testing and debugging. For one team or one release train, lazy-loaded routes in a single build (chapter 17) are simpler and safer.

Runtime composition costs round trips that a single build does not pay, so make the remotes discoverable early (a manifest in the HTML, preload hints) and keep shared dependencies to one copy, or the page pays for each team's choices in bytes.

**Model limits:** bytes for shared or isolated dependencies and whether a remote loads; it omits semver ranges for shared versions and runtime type mismatches between remotes. The load comparison shares bandwidth evenly, ignores caching across pages and treats execution time as free.

## How it's done in production

- webpack [Module Federation](https://webpack.js.org/concepts/module-federation/): hosts, remotes and the `shared` configuration
- [Module Federation](https://module-federation.io/): the bundler-independent project and its runtime
- Cam Jackson (martinfowler.com), [Micro Frontends](https://martinfowler.com/articles/micro-frontends.html): integration approaches and their trade-offs
- Michael Geers, [micro-frontends.org](https://micro-frontends.org/): techniques for one web app built by teams that ship features independently
- MDN [Import maps](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap): a native way to share one copy of a module

## Interview angle

1. When should you not use microfrontends? *Hint:* When one team ships one product on one release train: one build loaded in 3064 ms p75 against 3551 ms for runtime remotes, and the coupling buys no independence. *Follow-up:* What split would serve that team better?
2. What does finding remotes at runtime cost? *Hint:* The host loads, then fetches remote entries, then modules: 6 requests and two extra round trips in a chain. *Follow-up:* How would you see the chain in a trace?
3. How do you remove the remote loading chain? *Hint:* Put the remote entries and modules in the HTML as preloads when the server knows the page's remotes: 3258 ms p75. *Follow-up:* What does the server need to know for that?
4. What are the risks of shared singletons? *Hint:* A version mismatch made one remote ship its own React: 410 KB and 4503 ms p75, and two Reacts break hooks and context. *Follow-up:* How do you enforce one instance (challenge 1 checks the version range)?
5. How do you version the contract between host and remote? *Hint:* Expose a small versioned interface and reject incompatible contracts at load time (challenge 2). *Follow-up:* How long do you keep the old contract alive?
6. How do you isolate a failing remote? *Hint:* An error boundary with a fallback and a timeout around each remote: the down checkout left the host and admin working. *Follow-up:* What does the user see when a remote times out?
7. How do you secure code loaded from a remote? *Hint:* Load only from allowlisted origins over HTTPS, pin versions and limit script sources with CSP. *Follow-up:* What does subresource integrity not cover?
8. What makes SSR with microfrontends painful (chapter 26)? *Hint:* The server must resolve and render remotes too, and hydration needs the same remote versions as the HTML. *Follow-up:* Where do shared remotes get cached?

## Red flags

- Adopting microfrontends for a single team that deploys together
- Loading two copies of a singleton library such as React
- No error boundary or fallback around a remote, so one failure blanks the host
- Changing a remote's exposed contract without versioning it
- Loading remote code from an origin you do not control

## Challenges

1. **`createRangedFederation`**: share a dependency when a remote's version satisfies the host's semver `range`.
2. **`createContractGate`**: `acceptRemote({ contract })` rejects a remote whose contract differs from `hostContract`.

```bash
npx vitest run --config vitest.challenges.config.ts 37-module-federation-tradeoffs
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-10/37-module-federation-tradeoffs).

## Go further

- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): the simpler alternative with one build
- [Chapter 26](../../part-06/26-ssr-hydration/) (SSR and hydration): why server-rendering remotes is hard
- [Chapter 36](../36-iframe-isolation/) (iframe isolation): the heavier isolation option
- [Chapter 24](../../part-05/24-csp-and-trusted-types/) (CSP and Trusted Types): restricting where remote code can load from
