# 74 · Supply Chain and Third-Party Scripts

> Level: L5 · Part 17 · Builds on: 20, 24

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/74-supply-chain-and-third-party-scripts/). Bug cases on this topic: [Third-Party Scripts and Main Thread](https://frontendcasebook.com/defer-third-party/), [Third-Party AI Widgets and Data Leak](https://frontendcasebook.com/ai-widget-third-party/), [SRI for Third-Party Scripts](https://frontendcasebook.com/subresource-integrity/), [Dependency Trust and lockfiles](https://frontendcasebook.com/supply-chain-dependency/).
<!-- casebook:end -->

## The problem

Most of the code a front end ships was written by someone else. Each of the demo's 200 apps declares 25 dependencies and installs 138 packages on average, and the most depended-on package sits in all 200. When a malicious version of it is published and stays up for 6 hours, 178 apps install it on their next build because they resolve version ranges without a lockfile. On the page, six third-party scripts load from other people's servers: when one of those servers is compromised, as polyfill.io was in 2024 after its domain was sold, the modified file runs with the page's full authority for every visitor it is served to. And the same six scripts take 572 ms of blocking time per page load on average.

## How it works

![Diagram: lockfile, then SRI check, then third-party budget](diagram.svg)

`makeEcosystem` builds 3,000 packages where new packages prefer to depend on already-popular ones, so that, as in npm, a few packages reach large parts of the ecosystem; `makeApps` gives 200 apps 25 direct dependencies each and `closure` expands them to everything installed. `exposedApps` publishes a malicious version of the most depended-on package for 6 hours. Apps that resolve ranges on every build install it if any build falls in the window: 178. With a lockfile, only an update bot that refreshes the lockfile inside the window brings it in: 45. With a 3-day minimum release age, nothing newer than three days is installed, and a version removed within hours never is: 0.

`sri` computes Subresource Integrity hashes in the browser's format. `tamperedRuns` compromises each third-party script's server in turn. Without SRI, all 6 modified files run. With an `integrity` attribute on every script whose URL is pinned to a version, the browser refuses 4 of them; the 2 evergreen scripts (a tag manager and a chat widget whose URL always serves the latest code) cannot carry a hash, so their tampered versions still run. `mainThread` runs the six scripts' costs for 1,000 page loads: 861 ms of main-thread time and 572 ms of blocking time when everything loads at once, 480 ms and 258 ms when ads load when scrolled into view and the chat widget loads only when someone clicks its button.

## The code

- [`makeEcosystem`, `closure`, `makeApps`](supply-chain-and-third-party-scripts.ts): dependency graphs and what each app installs
- [`exposedApps`](supply-chain-and-third-party-scripts.ts): a malicious version against three install policies
- [`sri`, `THIRD_PARTIES`, `tamperedRuns`](supply-chain-and-third-party-scripts.ts): integrity hashes and a compromised CDN
- [`mainThread`](supply-chain-and-third-party-scripts.ts): third-party main-thread cost, eager against lazy

## Run it

```bash
npx tsx chapters/part-17/74-supply-chain-and-third-party-scripts/demo.ts
npx vitest run 74-supply-chain-and-third-party-scripts
```

<!-- demo-output:start -->
```text
MODEL: 200 apps, each declaring 25 dependencies from an ecosystem of 3000 packages
[1/3] A malicious version of the most depended-on package is live for 6 hours
install policy                       apps that contain package 0  apps that install the malicious version
-----------------------------------  ---------------------------  ---------------------------------------
version ranges, no lockfile          200                          178
lockfile, update bot merges daily    200                          45
lockfile, 3-day minimum release age  200                          0
[2/3] One third-party script's CDN is compromised and serves a modified file
compromised script  evergreen URL (no SRI possible)  without SRI  SRI on every pinned script
------------------  -------------------------------  -----------  --------------------------
tag manager         yes                              runs         runs
analytics           no                               runs         blocked
A/B testing         no                               runs         blocked
consent banner      no                               runs         blocked
ads                 no                               runs         blocked
chat widget         yes                              runs         runs
[3/3] Main-thread cost of the six third parties over 1000 page loads
loading                                              main-thread time per load  blocking time per load
---------------------------------------------------  -------------------------  ----------------------
every script on page load                            861 ms                     572 ms
ads when scrolled into view, chat on click (facade)  480 ms                     258 ms

RESULT: each app installs 138 packages on average for 25 it declared; package 0 reaches 200 of 200 apps (median package 2), and its malicious version lands in 178 with ranges and no lockfile, 45 with a daily update bot, 0 with a 3-day release age.
        a compromised CDN file runs for 6 of 6 scripts without SRI and 2 with it (the evergreen ones); lazy loading cuts third-party blocking time from 572 to 258 ms a load.
```
<!-- demo-output:end -->

## Trade-offs

A lockfile with a minimum release age trades freshness for safety: security fixes also wait three days unless they are exempted. Dependabot and Renovate skip their own delay for security updates by default, but an age gate in the package manager, such as pnpm's `minimumReleaseAge`, needs the fix added to its exclude list. SRI turns a compromised CDN into a broken feature instead of a breach, but only for pinned files, and every upgrade needs a new hash. Self-hosting third-party code removes the other server from the trust chain at the cost of keeping it updated yourself. Evergreen scripts that cannot be pinned are the hard case: isolate them in a sandboxed iframe (chapter 36), restrict where scripts may load from and send data to with a Content Security Policy (chapter 24), or drop them. Lazy loading and facades make third parties cheaper for most visitors, but the people who click still pay the full cost, and a facade must look like the real widget and swap it in on the first click.

**Model limits:** popularity grows by preferential attachment only, builds and bot updates are uniform over the day, a malicious version is removed after a fixed window, every script is one task with ±30% jitter, and scrolling and clicking are independent per visit. Real attacks also use typosquatting, install scripts and compromised maintainer accounts, which a lockfile does not stop on first install.

## How it's done in production

- [MDN: Subresource Integrity](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Subresource_Integrity) and the [W3C SRI specification](https://www.w3.org/TR/SRI/): the `integrity` attribute, hash format and how browsers choose the strongest algorithm
- [npm: package-lock.json](https://docs.npmjs.com/cli/v12/configuring-npm/package-lock-json) and [`npm audit`](https://docs.npmjs.com/cli/v12/commands/npm-audit): pinned trees with integrity hashes and known-vulnerability checks
- [npm: provenance statements](https://docs.npmjs.com/generating-provenance-statements) and [SLSA levels](https://slsa.dev/spec/v1.2/build-track-basics): proving a package was built from a given source by a given pipeline
- [OpenSSF Scorecard](https://openssf.org/projects/scorecard/): automated checks of a dependency's maintenance and security practices
- [web.dev: loading third-party JavaScript](https://web.dev/articles/optimizing-content-efficiency-loading-third-party-javascript) and [Lighthouse: third parties insight](https://developer.chrome.com/docs/performance/insights/third-parties): measuring and deferring third-party cost

## Interview angle

1. How does one compromised package reach so many apps? *Hint:* Through transitive dependencies: 25 declared become 138 installed, and the most depended-on package was in 200 of 200 apps. *Follow-up:* How would you find which of your apps contain a given package version?
2. What does a lockfile protect against, and what does it not? *Hint:* It stops new versions arriving on routine builds (178 exposed without one, 45 with a daily update bot) but not a malicious version you lock in yourself. *Follow-up:* How does a minimum release age help?
3. What is Subresource Integrity and when can you use it? *Hint:* A hash in the integrity attribute that the browser checks before running the file, so a tampered pinned script is blocked; evergreen URLs cannot carry one. *Follow-up:* What happens to the page when the check fails?
4. How would you handle a third-party script that must always load the latest version? *Hint:* Isolate it in a sandboxed iframe, limit it with a Content Security Policy, self-host a pinned copy, or question whether you need it: 2 of 6 tampered scripts still ran with SRI. *Follow-up:* What does sandboxing break?
5. How can an attacker get a public package installed in place of an internal one? *Hint:* Dependency confusion: a public package with the same name as an internal one and a higher version wins a resolver that checks both registries. *Follow-up:* How do scopes and registry configuration prevent it?
6. How do you measure what third parties cost your users? *Hint:* Attribute main-thread time and blocking time per origin in lab and field data: 572 ms of blocking time a load here. *Follow-up:* Who owns that budget?
7. How do you load a chat widget without paying for it on every page? *Hint:* A facade that looks like the button and loads the widget on click, cutting blocking time from 572 to 258 ms with ads lazy too. *Follow-up:* What can go wrong for the users who click?
8. What would you put in CI to reduce supply-chain risk? *Hint:* Lockfile enforcement, known-vulnerability and licence checks, provenance verification, a release-age delay and a review for new dependencies. *Follow-up:* How do you stop those checks from becoming noise?

## Red flags

- Installing with version ranges and no lockfile in CI
- Loading scripts from a CDN with no `integrity` attribute when the URL is pinned
- Internal package names that are not scoped or registry-locked
- Evergreen third-party scripts running in the main page with no CSP or sandbox
- Adding dependencies without asking what they pull in transitively
- No owner or budget for third-party main-thread time

## Challenges

1. **`verifyIntegrity`**: the browser's Subresource Integrity check: parse the metadata, keep only supported algorithms, and accept the body if it matches any hash of the strongest algorithm present.
2. **`createResolver`**: a dependency-confusion-safe resolver: internal names and scopes resolve only from the private registry, never falling back to the public one, and everything else resolves from the public registry within a caret range.

```bash
npx vitest run --config vitest.challenges.config.ts 74-supply-chain-and-third-party-scripts
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-17/74-supply-chain-and-third-party-scripts).

## Go further

- [Chapter 20](../../part-04/20-web-vitals/) (web vitals): how third-party blocking time shows up in INP and the field data
- [Chapter 24](../../part-05/24-csp-and-trusted-types/) (CSP and Trusted Types): limiting what a compromised script can load and where it can send data
- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): running untrusted third parties outside the page's origin
- [Chapter 66](../../part-16/66-dependency-graph-health/) (dependency graph health): the same graph thinking inside your own code
- [SLSA levels](https://slsa.dev/spec/v1.2/build-track-basics): what each level of build provenance guarantees
- [Chapter 134](../../part-25/134-package-publishing-and-build-provenance/) (package publishing and build provenance): the same attack from the publisher's side
