# 135 · Browser Incident Response

> Level: L6 · Part 25 · Builds on: 32, 49, 50, 131

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/135-browser-incident-response/).
<!-- casebook:end -->

## The problem

On Tuesday a team learns that Monday's release included a compromised dependency that read access tokens from the page and sent them to another server. They revert and deploy the fixed build in twenty minutes. On Thursday the attacker's server is still receiving tokens: people left tabs open since Monday, and the app's service worker serves its cached shell first, so returning visitors ran Monday's build again. The stolen tokens from Monday still work, and nobody can say which sessions ran the bad build.

Server incidents end when the bad code stops running on the server. A browser incident ends only when the bad code stops running in every browser that loaded it, and when everything it took has been made useless. The levers are the ones earlier chapters built for other reasons: the version check from chapter 49, the service worker lifecycle from chapter 32, feature flags from chapter 50 and session revocation from chapter 131. This chapter puts them in incident order. NIST's incident response guide (SP 800-61 Rev. 3, April 2025) frames the same work as detection, response and recovery; here each is measured.

## How it works

![Diagram: detect, then fix, then evict stale code](diagram.svg)

**Getting the bad build out of browsers.** `evict` follows 100,000 browsers running the bad build when the fix deploys. Half close the tab after an hour on average, 30% after a working day and 20% after days; 70% have the app's service worker, which serves a cached shell first; 3% have unsaved work in the tab.

- **Deploy the fix and wait**: 1,822,407 client-hours still on the bad build and 43,220 clients still on it a day later. A service worker client runs the cached bad shell on its next visit too: the navigation makes the browser check for a new worker, which then waits until no tab uses the old one.
- **Plus a version check that reloads tabs on a revoked build**: 1,314,125 client-hours and 38,559 a day later. Tabs without a service worker reload into the fix within 5 minutes; tabs with one reload into the same cached bad build, and 2,851 people lost unsaved drafts, 1,997 of them to a reload that changed nothing.
- **Plus a new service worker that skips waiting and drops old caches**: 14,084 client-hours and 1,154 a day later. The first reload installs the new worker, which activates at once with `skipWaiting()` and deletes the old caches; the next check loads the fix. The 1,154 closed their tab before the first check and will run the bad build for up to 10 minutes when they return. Browsers ignore HTTP caching headers when checking the worker script (`updateViaCache` defaults to `"imports"`), so a byte-different worker is picked up on the next navigation.
- **Plus saving drafts before a forced reload**: the same, with no drafts lost.

**Making what it took useless.** `revoke` takes 400,000 sessions, of which 90,000 ran the bad build while signed in; 5% of those were idle or offline, so none of their requests carried the bad build's id, and 150,000 sessions received a token while the bad build was live.

- **Fix the code only**: 90,000 stolen sessions still usable until they expire.
- **Revoke every session**: none usable, and 400,000 people signed out.
- **Revoke sessions whose requests carried the bad build's id**: 85,500 signed out and 4,500 missed. This only works if every API request already sends the build id (chapter 49), so the server can tell which sessions ran which build.
- **Plus revoke every token issued while the bad build was live**: none usable, 150,000 signed out. When people sign in again, the response can send `Clear-Site-Data: "cache", "storage"` to remove anything the old build left in the browser; the `"storage"` type also unregisters service workers. Leave out `"cookies"`: it runs after the response's `Set-Cookie` and would delete the new session.

**Knowing sooner.** `detect` follows 40 incidents over two years, drawn at 30%, 80% and 40%: 16 from a third-party script changed on its own server, 30 sending data to a domain the app never uses, 15 causing visible errors.

- **Customer reports**: 2,331 hours of exposure before anyone knew, none found within an hour.
- **Plus alerts on client error rates**: 1,394 hours, 9 within an hour, for the incidents that break something.
- **Plus CSP violation reports for unknown endpoints**: 456 hours, 30 within an hour. A `connect-src` list with `report-to` reports the first `fetch`, XHR or beacon to the attacker's domain, even in report-only mode.
- **Plus integrity hashes on third-party scripts**: 16 incidents prevented outright, because a changed script fails its hash (chapter 74), and 188 hours on the rest.

## The code

- [`clients`, `EVICT`, `badTime`, `evict`](browser-incident-response.ts): getting a bad build out of open tabs and service worker caches
- [`REVOKE`, `revoke`](browser-incident-response.ts): scoping session revocation
- [`incidents`, `DETECT`, `detect`](browser-incident-response.ts): how detection setups shorten exposure

## Run it

```bash
npx tsx chapters/part-25/135-browser-incident-response/demo.ts
npx vitest run 135-browser-incident-response
```

<!-- demo-output:start -->
```text
MODEL: a web app ships a build with a malicious dependency that reads tokens and sends them to an attacker's server
[1/3] 100,000 browsers running the bad build when the fix deploys
getting the bad build out                                          client-hours still running it  clients on it a day later  unsaved drafts lost
-----------------------------------------------------------------  -----------------------------  -------------------------  -------------------
deploy the fix and wait                                            1822407                        43220                      0
plus a version check that reloads tabs on a revoked build          1314125                        38559                      2851
plus a new service worker that skips waiting and drops old caches  14084                          1154                       2851
plus saving drafts before a forced reload                          14084                          1154                       0
[2/3] 400,000 sessions, 90,000 of which ran the bad build while signed in
revocation                                                 stolen sessions still usable  people signed out
---------------------------------------------------------  ----------------------------  -----------------
fix the code only                                          90000                         0
revoke every session                                       0                             400000
revoke sessions whose requests carried the bad build's id  4500                          85500
plus revoke tokens issued while the bad build was live     0                             150000
[3/3] 40 incidents over two years: how long until someone knows
detection                                         hours of exposure before detection  incidents found within an hour  incidents prevented
------------------------------------------------  ----------------------------------  ------------------------------  -------------------
customer reports                                  2331                                0                               0
plus alerts on client error rates                 1394                                9                               0
plus CSP violation reports for unknown endpoints  456                                 30                              0
plus integrity hashes on third-party scripts      188                                 19                              16

RESULT: deploying the fix and waiting left 1822407 client-hours on the bad build and 43220 clients still on it a day later; a version check cut that to 1314125 and 38559, because a cached app shell reloads into the same bad build; a service worker that skips waiting cut it to 14084 and 1154 but lost 2851 drafts, and saving drafts first lost 0
        fixing the code left 90000 stolen sessions usable; revoking every session signed out 400000 people; revoking by build id signed out 85500 and missed 4500; adding tokens issued during the window missed 0 and signed out 150000
        customer reports left 2331 hours of exposure across 40 incidents; error alerts cut it to 1394; CSP violation reports cut it to 456, with 30 found within an hour; integrity hashes prevented 16 third-party incidents and left 188 hours
```
<!-- demo-output:end -->

## Trade-offs

Each lever has to exist before the incident: a version check, a build id on every request, a service worker that can replace itself, a kill switch and CSP reporting cannot be added to browsers still running the bad build. Forced reloads end exposure fast and interrupt people, so save drafts first and reserve immediate reloads for revoked builds. `skipWaiting()` mixes old pages with a new worker for a moment, which is acceptable during an incident and risky as a default. Revoking everything is simple and signs out everyone; scoped revocation needs good records and still misses sessions that left no trace. `Clear-Site-Data` reaches only browsers that make a request, clears cookies across the whole registered domain, and support for some types varies. CSP reporting needs an endpoint that can take a flood and someone watching it.

**Model limits:** every client loaded the bad build before the fix; tab lifetimes, return times and session lengths are exponential; version checks run every 5 minutes; a forced reload always loses unsaved work unless it is saved first; 5% of exposed sessions left no build id; every token the bad build read was issued while it was live; detection times are exponential with fixed means (48 hours for reports, 2 for error alerts, 15 minutes for CSP reports); integrity hashes cover every third-party script.

## How it's done in production

- [NIST SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final): incident response recommendations aligned with the Cybersecurity Framework 2.0
- [web.dev: the service worker lifecycle](https://web.dev/articles/service-worker-lifecycle): update checks on navigation, byte-different workers, waiting and `skipWaiting()`
- [MDN: Clear-Site-Data](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Clear-Site-Data) and [the W3C specification](https://w3c.github.io/webappsec-clear-site-data/): the data types, quoting and support
- [MDN: ServiceWorkerRegistration.unregister](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/unregister) and [skipWaiting](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/skipWaiting): replacing or removing a worker
- [MDN: CSP report-to](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/report-to): where violation reports go

## Interview angle

1. You deployed the fix. Why is the bad code still running a day later? *Hint:* Open tabs run the old code until they reload, and a cached app shell serves the bad build on the next visit; 43,220 clients were still on it. *Follow-up:* What would you build before the next incident?
2. Why did a version check that reloads tabs not fix service worker clients? *Hint:* The reload was served by the old worker, and the new one waited; 1,997 drafts were lost for nothing. *Follow-up:* What does `skipWaiting()` change?
3. When is it acceptable to reload someone's tab without asking? *Hint:* For a revoked build, after saving drafts; for an old but safe build, when the tab is hidden or idle. *Follow-up:* How do you avoid a reload loop?
4. The bad build stole tokens. Whose sessions do you revoke? *Hint:* By build id (85,500 signed out, 4,500 missed), plus tokens issued during the window (150,000 signed out, none missed), against 400,000 for everyone. *Follow-up:* What must already be logged for this to work?
5. What does `Clear-Site-Data` do and not do? *Hint:* Clears cache, storage and service workers for the origin, and cookies for the whole site, on a response; it reaches only browsers that make a request. *Follow-up:* Which types would you send after an incident, and when?
6. How do you find out about a browser incident before customers do? *Hint:* CSP violation reports for unknown endpoints found 30 of 40 within an hour, against none from customer reports. *Follow-up:* What happens when the attacker uses an allowed domain?
7. Where does a kill switch help in an incident? *Hint:* It turns off the affected feature in running tabs without a reload, if the flag client listens for changes and is not itself the compromised code. *Follow-up:* What would you put behind one?
8. What goes in the runbook for a compromised frontend dependency? *Hint:* Revoke the build, deploy the fix with a skip-waiting worker, revoke sessions by build and window, clear site data on sign-in, rotate keys the build could reach, and review CSP reports for the window. *Follow-up:* What do you tell customers, and when?

## Red flags

- No way to tell which build a running tab or a request came from
- A service worker that serves the app shell from cache with no plan to replace itself
- A version check that reloads without saving drafts, or reloads into the same cached build
- "We reverted, so it's over" after a client-side compromise
- Revoking no sessions, or all of them by default
- No CSP reporting endpoint, or one nobody reads
- Third-party scripts loaded without integrity hashes
- Incident runbooks that only cover servers

## Challenges

1. **`parseClearSiteData`**: given a `Clear-Site-Data` header value, return the data types it clears, in this order: `cache`, `clientHints`, `cookies`, `executionContexts`, `prefetchCache`, `prerenderCache`, `storage`. Split on commas and trim; keep only values in double quotes that exactly match a type (case-sensitive); `"*"` means every type. Unquoted values, unknown types and different casing are ignored. `clientHints` is also cleared whenever `cache` or `cookies` is.
2. **`reloadDecision`**: given a tab's build number, `{ revoked, minimum }` from the version endpoint and the tab's state `{ dirty, hidden, idleMs }`, return what to do. A revoked build reloads now; a build below `minimum` reloads now if the tab is hidden or idle for at least 5 minutes, otherwise `"reload-when-idle"`; anything else is `"none"`. Any reload of a tab with unsaved work is `"save-then-reload"` instead of `"reload"`.

```bash
npx vitest run --config vitest.challenges.config.ts 135-browser-incident-response
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-25/135-browser-incident-response).

## Go further

- [Chapter 32](../../part-08/32-service-worker-cache/) (service worker cache): the cache that keeps bad builds alive
- [Chapter 49](../../part-14/49-deployment-skew-and-versioning/) (deployment skew and versioning): version checks and build ids on requests
- [Chapter 50](../../part-14/50-feature-flags-and-rollouts/) (feature flags and rollouts): flags that turn a feature off without a redeploy
- [Chapter 131](../131-session-theft-and-device-bound-sessions/) (session theft and device-bound sessions): what stolen sessions are worth
- [Chapter 134](../134-package-publishing-and-build-provenance/) (package publishing and build provenance): how the bad dependency got in
