# 49 · Deployment Skew and Versioning

> Level: L5 · Part 14 · Builds on: 06, 17, 32

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/49-deployment-skew-and-versioning/). Bug cases on this topic: [Build-Time Env vs Runtime Config](https://frontendcasebook.com/env-vars-build-time/), [GitHub Actions for Static Pages](https://frontendcasebook.com/github-actions-static-pages/), [The Deploy That Broke Every Open Tab](https://frontendcasebook.com/deploy-skew-chunk-404/).
<!-- casebook:end -->

## The problem

A deploy replaces the code on the server, not the code in open tabs. A user who loaded the app an hour ago is still running the old JavaScript, which asks for old lazy chunks by their hashed names and calls the API with the old request shape. If the deploy deletes the old chunks and changes the API in place, those tabs break on the next navigation that needs a deleted chunk or the old API shape. In the demo, 10,000 sessions open at deploy time, up to 8 hours long and navigating every 1 to 10 minutes, make 111,153 navigations after the deploy; deleting old assets and breaking the API fails 44.2% of them and hits 6,407 sessions. Keeping old assets and an N-1 compatible API for 1 hour still fails 23.7%. Adding a version poll every 5 minutes, which reloads the tab at its next navigation, fails 0, and so does a compatibility window as long as the longest open session.

## How it works

![Diagram: old sessions, then retained assets + N-1 API, then version poll](diagram.svg)

`openSessions(rng, count, longestMs)` generates sessions that are open at the deploy, at t = 0. Each has a seeded length up to `longestMs` (skewed short: in the demo half are under an hour and one in five runs past 4 hours), a start somewhere before the deploy, and a `Navigation` every 1 to 10 minutes. A navigation `needsNewChunk` 30% of the time (a route whose code-split chunk this tab has not loaded, chapter 17) and `callsChangedApi` 20% of the time.

A `Strategy` says how long the old assets and the old API shape stay available after the deploy (`oldAssetsKeptMs`, `oldApiKeptMs`) and whether the client polls for a new version (`pollEveryMs`). `simulateDeploy(sessions, strategy)` replays every navigation after t = 0 from a tab still on the old version: it fails if it needs a chunk that is gone or calls an API shape that is no longer accepted. With polling, the first poll after the deploy marks the tab outdated and its next navigation becomes a full reload onto the new version, which always succeeds. `longestRemaining` gives the time the last old session ends, which is the compatibility window that guarantees 0 failures without polling.

## The code

- [`openSessions`](deployment-skew-and-versioning.ts)
- [`simulateDeploy`, `STRATEGIES`](deployment-skew-and-versioning.ts)
- [`longestRemaining`](deployment-skew-and-versioning.ts)

## Run it

```bash
npx tsx chapters/part-14/49-deployment-skew-and-versioning/demo.ts
npx vitest run 49-deployment-skew-and-versioning
```

<!-- demo-output:start -->
```text
MODEL: a deploy at t = 0 with 10,000 sessions open, up to 8 h long, navigating every 1-10 min
[1/3] Navigations after the deploy that fail
strategy                          failed  of navigations   sessions hit
--------------------------------  ------  ---------------  ------------
delete old assets, break API      49093   44.2% of 111153  6407
keep old assets 1 h, N-1 API 1 h  26332   23.7% of 111153  2821
keep 1 h + version poll 5 min     0       0.0% of 111153   0
[2/3] A compatibility window as long as the longest session
  Longest session still open ends 7.9 h after deploy; keeping 8 h fails 0 navigations.
[3/3] What the numbers mean
  Old tabs keep running old code. Keep what they need until they reload, and tell them to reload at a safe moment.

RESULT: delete + break: 44.2% of post-deploy navigations fail; keep 1 h: 23.7%; keep 1 h + poll: 0.
        compatibility window ≥ longest session (8 h): 0 failures.
```
<!-- demo-output:end -->

## Trade-offs

Keeping old assets is cheap with content-hashed file names and long cache lifetimes (chapter 06): old and new chunks can sit side by side, and the cost is storage and a cleanup policy. Keeping the API backward compatible is the expensive half, because every breaking change becomes an expand and contract migration: add the new field, ship clients that use it, wait out the window, then remove the old one. A version poll shortens the window you must support but adds a request per interval per tab and a reload that must not interrupt the user, so reloads wait for a navigation and never fire with unsaved form input. A service worker (chapter 32) can pin a tab to its version, which helps consistency and can also keep users on an old version longer than you intended. Platform skew protection routes a tab's asset and data requests to the deployment its page loaded from, up to a maximum age (12 hours by default on Vercel Pro), at the cost of running several versions at once.

**Model limits:** every navigation is independent, chunks are never already cached, a reload always succeeds, and the poll detects the deploy at its first tick. Real sessions can sleep in background tabs for days and come back. The structure holds: failures come from old tabs touching things that are gone, and they fall to 0 when what old tabs need lives as long as they do, or when they are moved to the new version at a safe moment.

## How it's done in production

- Vercel, [Skew protection](https://vercel.com/docs/skew-protection): routing each client to the deployment it was loaded from
- Cloudflare Workers, [Versions and deployments](https://developers.cloudflare.com/workers/versions-and-deployments/): several versions live at once and gradual deployments between them
- Chrome for Developers, [Handling service worker updates](https://developer.chrome.com/docs/workbox/handling-service-worker-updates): telling the page a new version is waiting and reloading at the right time
- MDN [`Cache-Control`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control): immutable, long-lived caching for content-hashed assets
- Protocol Buffers, [Updating a message type](https://protobuf.dev/programming-guides/proto3/#updating): rules for changing a schema without breaking older readers
- Martin Fowler, [Parallel change](https://martinfowler.com/bliki/ParallelChange.html): expand, migrate and contract for breaking interface changes

## Interview angle

1. After a deploy, some users see "failed to fetch dynamically imported module". Why? *Hint:* Their open tab runs the old build, which requests old chunk names that the deploy deleted; in the demo deleting old assets and breaking the API fails 44.2% of post-deploy navigations. *Follow-up:* How long should old chunks be kept?
2. How do you change an API field without breaking open tabs? *Hint:* Expand and contract: accept both shapes, ship the client that sends the new one, wait out the compatibility window, then remove the old shape. *Follow-up:* How do you know nobody still sends the old shape?
3. How long must the compatibility window be? *Hint:* At least as long as the longest session that can still be open, which makes failures 0 by construction; in the demo that is 8 hours. *Follow-up:* What about a tab left open over a weekend?
4. How does a version poll help, and where does it go wrong? *Hint:* It tells old tabs a new build exists so they reload at the next navigation, cutting failures to 0; reloading at the wrong moment loses user input. *Follow-up:* What counts as a safe moment to reload?
5. Why do content-hashed file names matter for deploys? *Hint:* Old and new assets have different names, so both can be served at once and cached as immutable; overwriting `app.js` in place mixes versions. *Follow-up:* What happens to the HTML that points at them?
6. How does a service worker change deployment skew? *Hint:* It can keep serving the version a tab started with until every tab closes, which keeps a session consistent but can delay updates for days (chapter 32). *Follow-up:* When would you call `skipWaiting`?
7. How do you roll back a deploy safely? *Hint:* Rollback is another deploy: the new-then-old switch has the same skew, so both builds' assets and both API shapes must still be available. *Follow-up:* What breaks if the rollback deletes the new chunks?
8. How would you measure deployment skew in production? *Hint:* Send the build version with every request and error, and chart requests by client version after each deploy until the old version drains. *Follow-up:* What alert would tell you a deploy broke old clients?

## Red flags

- Deploys that delete the previous build's assets immediately
- Breaking API changes shipped in the same deploy as the client that needs them
- Overwriting un-hashed file names such as `app.js` in place
- A reload prompt that fires while the user has unsaved input
- No build version on requests and errors, so skew is invisible
- A rollback plan that assumes nobody is running the new client

## Challenges

1. **`createVersionPoller`**: poll a version endpoint on a `Clock`, report `updateAvailable()`, and from `onNavigate()` return `"reload"` only when an update is waiting and no form is dirty; `stop()` ends polling.
2. **`breakingChanges`**: compare an old and new request and response schema and list what breaks old clients: a new required request field, a removed response field, and a changed type, sorted.

```bash
npx vitest run --config vitest.challenges.config.ts 49-deployment-skew-and-versioning
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-14/49-deployment-skew-and-versioning).

## Go further

- [Chapter 06](../../part-02/06-http-cache-headers/) (HTTP cache headers): immutable caching for hashed assets
- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): the lazy chunks an old tab asks for
- [Chapter 32](../../part-08/32-service-worker-cache/) (service worker cache): versions pinned by a service worker
- [Chapter 50](../50-feature-flags-and-rollouts/) (feature flags and rollouts): separating deploy from release
- Google SRE workbook, [Canarying releases](https://sre.google/workbook/canarying-releases/): exposing a new version to a small share first
