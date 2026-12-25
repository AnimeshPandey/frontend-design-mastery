# 97 · Multi-Tenant SaaS Front Ends

> Level: L5 · Part 21 · Builds on: 41, 46, 50, 81

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/97-multi-tenant-saas-frontends/). Bug cases on this topic: [Feature Flags and UI Flicker on First Paint](https://frontendcasebook.com/feature-flag-ui-flicker/).
<!-- casebook:end -->

## The problem

A project tracker sells to companies, and each company is a tenant: a workspace with its own data, plan and brand. Many people belong to several. An agency designer works in three client workspaces, and a consultant keeps two tabs open on two of them. The app started single-tenant and added a workspace switcher later. The switcher writes the chosen workspace into a cookie and re-renders. Query cache keys still read `["issues", { status: "open" }]`, so after a switch the list shows the previous workspace's issues until the refetch lands. Across 1,000 sessions, 9231 of 28062 renders showed another workspace's rows, most of them from the cache. With two tabs, the cookie belongs to whichever tab switched last, and 384 of 3926 writes went to the wrong workspace, even after the cache keys were fixed.

Plans drift too. The bundle shipped a plan matrix (free, team, business, enterprise), but real tenants have a grandfathered plan, sales overrides, trials and upgrades in the middle of the day. Across 200 tenants the bundle showed 7 features tenants were not entitled to and hid 150 that they were. Then enterprise customers ask for their own logo and colours, which tempts teams into a build per tenant.

## How it works

![Diagram: tenant in URL, then scoped cache keys, then server entitlements](diagram.svg)

**Put the tenant in the URL and in every key.** `run` replays the sessions under four strategies. Clearing every cache on a switch removes the stale rows but not the cookie problem, and it drops the cache hit rate to 17.8%, because switching back refetches everything. Adding the tenant to cache keys while keeping it in a cookie still showed other tenants' rows in 3238 renders: the server answers for the cookie's tenant, not the tab's. With the tenant in the URL path (`/acme/issues`) and every query key, service-worker cache name and storage key derived from it, no render showed another tenant's rows, no write went astray, and the hit rate rose to 35.1%, because returning to a workspace you just left is served from cache. The cost is memory, 18213 cache entries against 3552, so evict inactive tenants after a few minutes, as TanStack Query does by default: it drops inactive queries after 5 minutes.

**Let the server decide entitlements.** `truth` is what billing says. It covers plan features, a grandfathered `team-2023` plan that extends team, sales overrides with expiry dates, trials until they end, and scheduled upgrades. `decide` compares three ways the UI can learn it. The bundled matrix knows none of the exceptions. Entitlements fetched at sign-in are right in the morning, but by the end of a 9-hour day they showed 83 features wrongly and hid 82, on 26 of 200 tenants, as trials ended and upgrades landed. Entitlements refreshed when they change were never wrong. They can be pushed on the tenant's realtime channel, or refetched on focus when a version number moves. Feature flags face the same choice (chapter 50): evaluating on the server keeps the rules private, at the cost of a request or values embedded in the page. The server's answer should carry a reason, such as "Available during your trial" or "Limit reached: 20 projects", so the UI can disable a control and explain why instead of hiding it.

**One build, branded at the edge.** `theming` compares three ways to brand 500 tenants. A build per tenant means 500 builds and 6000 CDN objects per release, plus an 850 KB download to switch tenant. Fetching a theme after the app starts shows the default brand for 1467 ms at the 75th percentile, a flash of the wrong logo on every first visit. Inlining the tenant's CSS custom properties into the HTML at the edge (chapter 81), chosen by host name or path, shows the right brand from the first paint with one build and 24 KB to switch. The edge must then key its HTML cache by host or tenant, or send `Vary` naming the request header that picks the tenant; otherwise one tenant's brand is served to everyone. Check the defaults: CloudFront's key holds the distribution's own domain, not the host the visitor asked for, and Cloudflare ignores `Vary` unless a cache rule turns it on. Chapter 41 covers what swapping tokens costs at runtime.

## The code

- [`STRATEGIES`, `sessions`, `run`](multi-tenant-saas-frontends.ts): tenant switches across tabs, cache keys and where the current tenant lives
- [`PLANS`, `LEGACY`, `tenants`, `truth`](multi-tenant-saas-frontends.ts): what billing says: plans, a grandfathered plan, overrides, trials and upgrades
- [`ENTITLEMENTS`, `decide`](multi-tenant-saas-frontends.ts): three ways the UI learns entitlements
- [`THEMES`, `visits`, `theming`](multi-tenant-saas-frontends.ts): white-label branding for 500 tenants

## Run it

```bash
npx tsx chapters/part-21/97-multi-tenant-saas-frontends/demo.ts
npx vitest run 97-multi-tenant-saas-frontends
```

<!-- demo-output:start -->
```text
MODEL: a B2B app where people belong to 2-4 tenants (workspaces) and switch between them, sometimes with two tabs open on different tenants
[1/3] 1,000 sessions of 40 actions: views, writes and tenant switches
strategy                                       renders showing another tenant's rows  writes sent to the wrong tenant  cache hits  cache entries kept
---------------------------------------------  -------------------------------------  -------------------------------  ----------  ------------------
tenant in a cookie, cache keys without tenant  9231 of 28062                          384 of 3926                      29.9%       12625
tenant in a cookie, clear caches on switch     3033 of 28062                          384 of 3926                      17.8%       3552
tenant in a cookie, tenant in cache keys       3238 of 28062                          384 of 3926                      32.1%       18213
tenant in the URL, tenant in cache keys        0 of 28062                             0 of 3926                        35.1%       18213
[2/3] 200 tenants x 20 features, checked at the end of a 9-hour day (upgrades, trials ending, sales overrides, a grandfathered plan)
how the UI decides                               features shown but not entitled  features hidden but entitled  tenants with a wrong screen
-----------------------------------------------  -------------------------------  ----------------------------  ---------------------------
plan matrix shipped in the bundle                7                                150                           58 of 200
entitlements from the server at sign-in          83                               82                            26 of 200
server entitlements, refreshed when they change  0                                0                             0 of 200
[3/3] White-label branding for 500 tenants: 2,000 first visits
approach                               builds per release  CDN objects per release  default brand shown first, 75th percentile  download to switch tenant
-------------------------------------  ------------------  -----------------------  ------------------------------------------  -------------------------
a build per tenant                     500                 6000                     0 ms                                        850 KB
theme fetched after the app starts     1                   512                      1467 ms                                     24 KB
theme inlined in the HTML by the edge  1                   512                      0 ms                                        24 KB

RESULT: cache keys without the tenant showed another tenant's rows in 9231 of 28062 renders; the tenant in the URL and in every key showed none and kept a 35.1% hit rate, against 17.8% when caches are cleared on each switch
        a tenant kept in a cookie sent 384 of 3926 writes to the wrong tenant when two tabs were open, even with scoped cache keys
        a plan matrix in the bundle got 7 features shown and 150 hidden wrongly; entitlements fetched at sign-in 83 and 82 by the end of the day; refreshed on change, none
        a build per tenant means 500 builds per release; fetching the theme after start shows the default brand for 1467 ms at the 75th percentile; inlining it at the edge, 0 ms with one build
```
<!-- demo-output:end -->
## Trade-offs

The tenant in the URL makes links shareable and tabs independent, but every route and link helper must carry it, and old links without it need a redirect to the last-used tenant. A subdomain per tenant (`acme.example.com`) gives the same isolation plus separate storage and content security policies per origin, and cookies that stay on one host when set without a `Domain` attribute (the `__Host-` prefix enforces it), at the cost of wildcard certificates and a sign-in that spans subdomains. Caching several tenants costs memory. Server entitlements cost a request at sign-in and a channel for changes, and the server must still enforce them: the client copy only decides what to show. Runtime theming limits a brand to what tokens can express; a tenant that wants a different layout needs configuration (chapter 98), not a fork.

**Model limits:** one cache per tab with no eviction, a server that answers instantly for whichever tenant it is told, writes that land on the right or wrong tenant with no membership check to refuse them, entitlements compared only at the end of the day, theme fetch time modelled as boot time plus one round trip, and no service-worker or CDN cache in the switching model.

## How it's done in production

- [AWS SaaS Lens: core isolation concepts](https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/core-isolation-concepts.html): silo, pool and bridge isolation, and isolation that varies by tier
- [Azure: tenancy models for a multitenant solution](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenancy-models): from a deployment per tenant to fully shared, isolation, noisy neighbours and per-tenant configuration
- [OWASP multi-tenant security cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html): tenant context, cross-tenant access, and cache and session isolation
- [TanStack Query: query keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys): keys must include every variable the query depends on
- [Stripe: entitlements](https://docs.stripe.com/billing/entitlements): features attached to products, and the active entitlements of each customer
- [Vercel: multi-tenant platform concepts](https://vercel.com/docs/platforms/multi-tenant-platforms/concepts): finding the tenant from the subdomain, a custom domain or the path before pages render, and wildcard certificates
- [MDN: Vary](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Vary): telling caches which request headers change a response

## Interview angle

1. After switching workspace, a user briefly sees the previous workspace's issues. Why? *Hint:* Cache keys without the tenant; they caused most of the 9231 of 28062 renders that showed another tenant's rows. *Follow-up:* Which other caches need the tenant: service worker, CDN, local storage?
2. Why not keep the current tenant in a cookie? *Hint:* Two tabs share one cookie, and 384 of 3926 writes reached the wrong tenant. *Follow-up:* What should the server do when the URL's tenant is not one the session belongs to?
3. Clear every cache on a switch, or scope keys by tenant? *Hint:* Clearing removes stale rows but drops the hit rate to 17.8%; scoped keys with the tenant in the URL keep 35.1% and cost memory. *Follow-up:* How would you evict tenants nobody is looking at?
4. Where should plan entitlements live? *Hint:* On the server, with reasons; a bundled matrix got 157 features wrong across 200 tenants. *Follow-up:* How does an open tab learn about an upgrade?
5. A trial ends while someone is using a trial feature. What should they see? *Hint:* Refreshed entitlements, a disabled control with a reason and an upgrade link, and their work kept. *Follow-up:* Who enforces it if the tab never refreshes?
6. How would you brand one app for 500 enterprise tenants? *Hint:* One build with tenant tokens inlined in the HTML at the edge, not 500 builds per release. *Follow-up:* How do you key the edge's HTML cache?
7. A subdomain per tenant or the tenant in the path? *Hint:* Subdomains isolate storage per origin and host-only cookies per host; paths are simpler to route and certify. *Follow-up:* How does sign-in work across subdomains?
8. How do you prove no screen can leak across tenants? *Hint:* Check that every cache key contains the tenant, and run end-to-end tests with two tenants in two tabs. *Follow-up:* What about logs and analytics events?

## Red flags

- Query keys, service-worker caches or storage keys without the tenant
- The current tenant held only in a cookie or a global store that tabs share
- A plan matrix compiled into the bundle
- Entitlements loaded once at sign-in and never refreshed
- A build or a fork per enterprise customer
- Edge HTML cached without the host or tenant in the cache key

## Challenges

1. **`unscopedKeys`**: given a log of `{ tenant, key }` query-key uses and the names of global keys (`me`, `plans`), return every key that was used by a tenant whose id appears nowhere in it, as JSON, once each, in first-seen order. Search nested arrays and objects, and match whole string ids only.
2. **`entitled`**: given plans that can extend another plan and raise its limits, and a tenant with overrides, a trial and usage, decide one feature and return the reason the UI should show: `override`, `plan`, `trial`, `limit` or `not in plan`.

```bash
npx vitest run --config vitest.challenges.config.ts 97-multi-tenant-saas-frontends
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-21/97-multi-tenant-saas-frontends).

## Go further

- [Chapter 46](../../part-13/46-query-cache-and-invalidation/) (query cache and invalidation): keys, invalidation and request deduplication
- [Chapter 50](../../part-14/50-feature-flags-and-rollouts/) (feature flags and rollouts): evaluating flags on the server or the client, and gated rollouts
- [Chapter 81](../../part-18/81-cdn-and-edge-architecture/) (CDN and edge architecture): cache keys, `Vary` and variants computed at the edge
- [Chapter 41](../../part-12/41-theming-runtime-cost/) (theming runtime cost): what swapping design tokens costs at runtime
- [Chapter 96](../96-authorization-in-the-ui/) (authorization in the UI): permissions inside one tenant
