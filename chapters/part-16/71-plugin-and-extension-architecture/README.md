# 71 · Plugin and Extension Architecture

> Level: L5 · Part 16 · Builds on: 05, 36, 53

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/71-plugin-and-extension-architecture/). Bug cases on this topic: [INP and the 200ms Long Task](https://frontendcasebook.com/inp-long-tasks/).
<!-- casebook:end -->

## The problem

A document editor opens itself to third-party plugins, and the first version passes every plugin the editor's own API object. That is simple and it works until two things happen. A popular plugin is compromised and starts reading the clipboard and posting documents to a server, which it can do because the object it was given can do everything: all 20 plugins in the demo can call clipboard, storage and network, whatever they said they needed. And typing starts to stutter: every keystroke runs 20 plugins' hooks in one task, 62 of 1,000 events become long tasks, and the long-task reports from users' browsers blame "plugins" without saying which one.

## How it works

![Diagram: plugin manifest, then capability facade, then host API](diagram.svg)

`createHost` is the editor's full API, one method per capability. `capabilityFacade` builds, for each plugin, a frozen object with only the methods its manifest was granted, so an ungranted call has nothing to call. `makePlugins` gives 20 plugins one to three capabilities each, marks two as compromised and one as slow; `attempts` lists what each plugin tries; `runPlugins` counts how many plugins could reach a privileged capability and how many ungranted calls succeed. Through a shared host object, 20 of 20 plugins can and all 4 ungranted calls succeed; through facades, only the 10 that were granted one can, and 0 ungranted calls succeed.

`simulateEvents` runs every plugin's hook for each of 1,000 events, either all in one task or each in its own task with its duration recorded against the plugin. Bundled, the 62 long tasks and 12,114 ms of blocking time cannot be attributed; split and timed, plugin 13 owns 100.0% of the blocking time, and blocking drops to 10,339 ms because the other plugins no longer add to the slow plugin's tasks.

**Activation.** The third comparison asks when each plugin's code should load. A manifest lists activation events, such as opening a file in a given language or running a command, and VS Code calls an extension's `activate()` once, on the first of them. `activationSession` gives the 20 plugins an activation cost of 10–150 ms each: 4 serve the file opened at launch, 10 see a command some time in the next ten minutes, and 6 are never used. `activationRun` boots the editor core in 300 ms and runs each activation as one main-thread task; the boot time, the costs and the usage are the model's assumptions. Activating everything at startup, as the `*` event does, held the first paint back to 1774 ms. Activating each plugin on its own event, but during boot, painted at 591 ms; running those activations after the first paint brought it to 300 ms, and the opened file's plugins were ready at 591 ms either way. Both activated only 14 of 20 plugins, 1102 ms of work instead of 1474, but each command paid for its plugin's activation: up to 133 ms. Adding `onStartupFinished`, which activates the rest once startup is done, removed that wait, at the price of activating all 20 and 13 long tasks in the seconds after the first paint, just as the user starts typing.

## The code

- [`createHost`, `capabilityFacade`, `CAPABILITIES`, `PRIVILEGED`](plugin-and-extension-architecture.ts): the host API and per-plugin facades
- [`makePlugins`, `attempts`, `runPlugins`](plugin-and-extension-architecture.ts): grants, compromised plugins and what gets through
- [`simulateEvents`](plugin-and-extension-architecture.ts): long tasks with and without per-plugin attribution
- [`activationSession`, `ACTIVATION`, `activationRun`](plugin-and-extension-architecture.ts): when plugins activate, and what the first paint and the first command pay for it

## Run it

```bash
npx tsx chapters/part-16/71-plugin-and-extension-architecture/demo.ts
npx vitest run 71-plugin-and-extension-architecture
```

<!-- demo-output:start -->
```text
MODEL: an editor with 20 plugins; plugins 4 and 11 are compromised, plugin 13 sometimes blocks for 120–300 ms
[1/3] Calls to capabilities a plugin was never granted (clipboard, storage, network)
design              plugins able to call a privileged API  calls outside the grant  calls that succeeded
------------------  -------------------------------------  -----------------------  --------------------
shared host object  20 of 20                               4                        4
capability facade   10 of 20                               4                        0
[2/3] 1000 editor events, each running all 20 plugins' hooks on the main thread
scheduling                                  long tasks  blocking time  longest task  blamed plugin     its share of blocking
------------------------------------------  ----------  -------------  ------------  ----------------  ---------------------
every plugin's hook in one task             62          12114 ms       324 ms        unknown (all 20)  -
one task per plugin hook, timed per plugin  62          10339 ms       296 ms        plugin 13         100.0%
[3/3] When to activate 20 plugins: 4 serve the file opened at launch, 10 see a command later, 6 go unused; each activation is one main-thread task of 10–150 ms
activation                                                    first paint  file fully ready  plugins activated  activation work  long tasks after paint  slowest command wait
------------------------------------------------------------  -----------  ----------------  -----------------  ---------------  ----------------------  --------------------
all at startup ("*")                                          1774 ms      1774 ms           20 of 20           1474 ms          0                       0 ms
on its activation event, run during boot                      591 ms       591 ms            14 of 20           1102 ms          7                       133 ms
on its activation event, after first paint                    300 ms       591 ms            14 of 20           1102 ms          10                      133 ms
on its event, the rest after first paint (onStartupFinished)  300 ms       591 ms            20 of 20           1474 ms          13                      0 ms

RESULT: a shared host object lets 20 of 20 plugins call clipboard, storage or network and 4 of 4 ungranted calls succeed; a capability facade: 10 plugins, 0 calls.
        in one task per event the 62 long tasks blame all 20 plugins; timed per plugin, plugin 13 gets 100.0% of 10339 ms blocking (12114 ms when bundled).
        activation: all at startup paints at 1774 ms; on each event after first paint, 300 ms with 14 of 20 activated, but a command waits up to 133 ms; onStartupFinished removes that wait for 13 long tasks after paint.
```
<!-- demo-output:end -->

## Trade-offs

A capability facade is the cheapest boundary and it stops honest plugins from overreaching, but it is not security on its own: code running in the same JavaScript realm can still reach `fetch`, `localStorage` and the DOM through globals, and can tamper with shared prototypes. Untrusted plugins need an environment of their own with the facade as the only bridge. A sandboxed iframe (chapter 36) is a separate realm whose opaque origin keeps it out of the app's DOM, cookies and storage, though it can still reach the network unless a Content Security Policy blocks it. An SES compartment in a hardened realm starts with no `fetch` or other host APIs. A worker is a separate realm too, but one loaded from the page's own origin shares it, so it can still call `fetch` and open that origin's IndexedDB. An iframe or worker costs message passing, async-only APIs and a separate copy of any library the plugin uses. Splitting hooks into separate tasks makes attribution and responsiveness better but lets the document change between plugins, so hooks must tolerate it; running hooks in a worker removes them from the main thread entirely, at the cost of copying data. A versioned contract lets the host evolve while old plugins keep working, but every supported major version is code the host team must keep running and testing.

Activate on the event and paint before activating anything: the 300 ms first paint cost the opened file's plugins nothing. Laziness moves the cost to the first use of each command, so keep `activate()` cheap, registering handlers and leaving heavy setup to the first call. Warming the rest after startup removes that wait only where activation cannot block input: VS Code runs extensions in a separate extension host process, while a host that activates plugins on the main thread turns the warm-up into long tasks during the user's first seconds of typing. Keep `*`, as VS Code's own docs ask, for a plugin that no other activation event can serve.

**Model limits:** each capability is one method with no arguments, grants are fixed at install, plugin costs are drawn independently per event, and the scheduler ignores input priority and the time between tasks. Real attribution comes from wrapping calls with timers or from Long Animation Frame entries, both noisier than this. The activation comparison uses a fixed 300 ms boot, activation costs drawn evenly from 10–150 ms, activations that never yield or overlap, and commands spread over ten minutes from one second after launch, so few arrive during the warm-up; it ignores the memory unused plugins hold once activated.

## How it's done in production

- [VS Code: activation events](https://code.visualstudio.com/api/references/activation-events): `*` activates at startup and is meant only for when nothing else works; `onStartupFinished` activates some time after startup without slowing it; `activate()` runs once, on the first declared event
- [VS Code: extension manifest](https://code.visualstudio.com/api/references/extension-manifest) and [extension host](https://code.visualstudio.com/api/advanced-topics/extension-host): activation events, `engines.vscode` ranges and extensions running out of the UI process
- [Figma: how plugins run](https://developers.figma.com/docs/plugins/how-plugins-run/): a main-thread sandbox with a restricted API plus an iframe for UI and network
- [Chrome extensions: permissions list](https://developer.chrome.com/docs/extensions/reference/permissions-list): capabilities declared in a manifest; the intrusive ones trigger warnings the user must accept
- [SES (Hardened JavaScript)](https://github.com/endojs/endo/tree/master/packages/ses) and the [ShadowRealm proposal](https://github.com/tc39/proposal-shadowrealm): isolating untrusted code inside one page (ShadowRealm, still at Stage 2.7, protects integrity but not availability or confidentiality)
- [MDN: `PerformanceLongAnimationFrameTiming`](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongAnimationFrameTiming): script attribution for slow frames, Chromium's answer to "which code blocked?" (Chrome 123+, not in Firefox or Safari; no attribution inside cross-origin iframes or workers)
- [Wikipedia: capability-based security](https://en.wikipedia.org/wiki/Capability-based_security): unforgeable references as authority, the model behind the first challenge

## Interview angle

1. How would you give third-party plugins access to your app's API safely? *Hint:* Give each plugin a facade with only the capabilities its manifest was granted: 0 ungranted calls succeed against 4 through a shared host object. *Follow-up:* Why is that not enough for untrusted code?
2. What does a plugin need to be isolated from beyond your API object? *Hint:* Globals such as fetch, storage and the DOM, and shared prototypes; untrusted code needs its own realm, such as a sandboxed iframe, or an SES compartment, with the facade as the only bridge. *Follow-up:* What does that cost the plugin author?
3. Typing gets slow after installing plugins. How do you find the culprit? *Hint:* Run each plugin's hook in its own task and time it per plugin: plugin 13 owned 100.0% of blocking time, which the bundled trace could not show. *Follow-up:* What would you do automatically once you know?
4. How do you keep old plugins working while the host API evolves? *Hint:* Plugins declare a contract range, the host keeps supporting old major contracts and binds each plugin to the newest one its range accepts. *Follow-up:* How long do you keep an old major version alive?
5. When should a plugin's code load? *Hint:* On its activation event, after the first paint: 300 ms to first paint against 1774 ms for everything at startup, and only 14 of 20 plugins ever activated. *Follow-up:* What must the manifest declare so the host can do that?
6. How do you stop one broken plugin from taking down the editor? *Hint:* Catch and contain its errors per plugin, time-box its hooks, and disable it automatically after repeated failures. *Follow-up:* How do you tell the user?
7. Lazy activation made a command wait 133 ms. What do you change? *Hint:* Keep `activate()` cheap and defer heavy setup to first use; warming plugins after startup removed the wait but added 13 long tasks after the first paint. *Follow-up:* Why can VS Code warm extensions after startup without that jank?
8. How do you revoke a capability you already granted? *Hint:* Use tokens checked on every call rather than raw references, so revoking one cuts off everything derived from it. *Follow-up:* What happens to calls already in flight?

## Red flags

- Passing the whole app object or store to plugins
- Running untrusted plugin code in the main page's realm with only a convention for what it may touch
- No per-plugin timing, so slow plugins show up only as "the editor is slow"
- Breaking the plugin API in a minor release
- Plugins that fail silently with no per-plugin error reporting

## Challenges

1. **`createAuthority`**: capability tokens: `mint` returns an opaque token that a copy or JSON round trip cannot forge, `attenuate` derives a token with a subset of the capabilities, and `revoke` disables a token and every token derived from it.
2. **`createExtensionHost`**: a versioned extension contract: given the contract versions the host supports and the methods each provides, bind a plugin to the newest contract its caret range accepts and report methods it uses that the contract lacks.

```bash
npx vitest run --config vitest.challenges.config.ts 71-plugin-and-extension-architecture
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-16/71-plugin-and-extension-architecture).

## Go further

- [Chapter 05](../../part-01/05-long-tasks-and-yield/) (long tasks and yield): why splitting work into tasks keeps input responsive
- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): the realm boundary untrusted plugins need
- [Chapter 53](../../part-14/53-client-resilience-patterns/) (client resilience patterns): containing failures per dependency, applied to plugins
- [Chapter 68](../68-component-api-design/) (component API design): versioning a public API that other people build on
- [VS Code: extension host](https://code.visualstudio.com/api/advanced-topics/extension-host): a large plugin system that runs extensions out of the UI process
