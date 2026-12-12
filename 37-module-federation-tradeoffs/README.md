# 37 · Module Federation Tradeoffs

> Level: L5 · Part 10 · Builds on: 17

> Shared dep byte cost vs isolation.

## The problem

Module federation lets separately built and deployed applications load each other's code at runtime. Teams can ship independently, but the host and its remotes now share a runtime contract: the same React instance, compatible versions of shared libraries, and a way to fail without taking the page down. Without discipline you get duplicated framework bytes, version skew, and a single broken remote that blanks the page.

## How it works

![Diagram](../assets/37-module-federation-tradeoffs.svg)

`createFederationModel()` registers a host and remotes with their dependencies as `Package`s, each with a name, size and version. `bundleBytes('shared')` counts a dependency once when versions match, while `'isolated'` counts it per remote and lists the duplicates. `loadRemote(name)` reports whether the host stayed up and whether the remote loaded, returning an error such as `remote-unavailable` when a remote is down. In the demo, sharing React gives 290,000 bytes against 390,000 isolated, and a down checkout remote leaves the host up with the admin remote still loading.

## The code

- [`createFederationModel`](module-federation-tradeoffs.ts)

## Run it

```bash
npx tsx 37-module-federation-tradeoffs/demo.ts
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
[3/3] What the numbers mean
  Sharing matching versions saves bytes; isolation duplicates; host stays up.

RESULT: shared 290000B vs isolated 390000B; remote fail hostUp=true.
        Federation trades deploy independence for shared-dep coupling.
```
<!-- demo-output:end -->

## Trade-offs

Federation buys independent deploys and team autonomy, but pays with runtime coupling: shared singletons such as React must agree, version ranges must be managed, and a remote is code you load and run at runtime, so you must trust it. It also complicates SSR, testing and debugging. For one team or one release train, lazy-loaded routes in a single build (chapter 17) are simpler and safer.

**Model limits:** bytes for shared or isolated dependencies and whether a remote loads; it omits semver ranges for shared versions, the network cost of loading remotes and runtime type mismatches between them.

## How it's done in production

- webpack [Module Federation](https://webpack.js.org/concepts/module-federation/): hosts, remotes and the `shared` configuration
- [Module Federation](https://module-federation.io/): the bundler-independent project and its runtime
- Martin Fowler [Micro Frontends](https://martinfowler.com/articles/micro-frontends.html): integration approaches and their trade-offs
- [micro-frontends.org](https://micro-frontends.org/): the original case for independently deployed front ends
- MDN [Import maps](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap): a native way to share one copy of a module

## Interview angle

1. When should you not use microfrontends? *Hint:* When one team ships one product on one release train, since the runtime coupling and tooling cost buy no independence. *Follow-up:* What would be a better split for that team?
2. How do you version the contract between host and remote? *Hint:* Expose a small versioned interface, reject incompatible contracts at load time and keep old versions alive during a rollout. *Follow-up:* How long do you support the old contract?
3. What makes SSR with microfrontends painful (chapter 26)? *Hint:* The server must resolve and render remotes too, and hydration needs the same remote versions as the HTML, which multiplies failure modes. *Follow-up:* Where do shared remotes get cached?
4. How do you secure code that is loaded from a remote? *Hint:* Load only from allowlisted origins over HTTPS, pin or integrity-check versions where possible and use CSP to limit script sources. *Follow-up:* What does subresource integrity not cover?
5. What are the risks of shared singletons? *Hint:* Two copies of React break hooks and context, so the host must guarantee one instance and compatible versions. *Follow-up:* How do you enforce a single instance?
6. How does federation deliver deploy independence, and what does it cost? *Hint:* Teams deploy on their own schedule, at the price of runtime version coupling, shared dependencies and harder end-to-end testing. *Follow-up:* Which tests catch version skew?
7. How do you isolate a failing remote? *Hint:* Wrap each remote in an error boundary with a fallback and a timeout, so the demo's down checkout leaves the host and admin working. *Follow-up:* What does the user see when a remote times out?
8. How do you measure duplicated bytes? *Hint:* Compare total bytes in shared and isolated modes, such as 290,000 versus 390,000, and report the duplicated package names. *Follow-up:* Which duplicates are worth removing first?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/37-module-federation-tradeoffs).

## Go further

- [Chapter 17](../17-code-splitting/) (code splitting): the simpler alternative with one build
- [Chapter 26](../26-ssr-hydration/) (SSR and hydration): why server-rendering remotes is hard
- [Chapter 36](../36-iframe-isolation/) (iframe isolation): the heavier isolation option
- [Chapter 24](../24-csp-and-trusted-types/) (CSP and Trusted Types): restricting where remote code can load from
