# Interview 20 · Design a microfrontend platform for 20 teams

> 45-minute frontend system design mock. Level: L6. Chapters: 36, 37, 49, 64, 65, 66, 67, 68.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Why split at all, team count, release cadence, shared shell, framework mix |
| Estimate | 5 | Shared dependency weight, number of remotes per page, build time, deploy frequency |
| API and client model | 5 | Remote manifest, composition contract, shared-dependency policy, events between apps |
| Component tree | 10 | Shell, router, remote loader, error boundaries, design system, shared services |
| Deep dives | 15 | Split boundaries, shared dependencies, version skew, isolation, migration path |
| Wrap | 5 | Ownership, platform metrics, when not to use microfrontends |

## Clarifying questions

1. Why are we splitting the front end? → 20 teams share one repository and one release train; a release takes two days and any team's regression blocks everyone.
2. How is the product organized? → About 30 areas (search, product pages, checkout, account, help, admin tools), each owned by one team.
3. Must every team use the same framework? → Most use React; two teams have a legacy Angular area that will be migrated over the next year.
4. Is there a shared page shell? → Yes: header, navigation, sign-in state and the design system appear on every page.
5. How often do teams want to deploy? → Several times a day each, independently.
6. Is the app server-rendered? → Product and search pages are, for SEO; account and admin pages are client-rendered.
7. Do areas talk to each other on one page? → Rarely: the cart badge in the header updates when checkout adds an item, and search results link to product pages.
8. Are any areas built by outside parties? → One partner widget (reviews) is third-party code.
9. What are the performance targets? → LCP under 2.5 s at the 75th percentile on mid-range phones, the same as today.

## Client-cost estimate

- **Shared dependencies:** React, the router and the design system are about 180 KB compressed; if each of 3 areas on a page bundles its own copy, the page ships 540 KB of duplicate framework code.
- **Remotes per page:** a typical page composes the shell plus 1-3 areas; each remote costs one manifest lookup and one or two script requests on first visit.
- **Builds:** a single build of everything takes about 25 minutes; split into 30 areas with affected-only builds, a typical change rebuilds 1-3 areas in a few minutes.
- **Deploys:** 20 teams deploying 3 times a day is about 60 deploys a day, so version skew between the shell and areas is permanent, not occasional.
- **Session length:** the longest sessions (admin tools) run about 8 hours, which sets how long old assets must stay available.

## API and client model

- `GET /v1/remotes/manifest` returns, for each area, its current entry URL, version, required shell contract range and owned routes; the shell caches it and refreshes on navigation.
- `GET /v1/remotes/manifest?pin={releaseId}` returns a pinned manifest for canaries and rollbacks.
- `POST /v1/remotes/{area}/release` registers a new version after its checks pass; `POST /v1/remotes/{area}/rollback` points the manifest back to the previous one.
- Composition contract: each area exports `mount(element, context)` and `unmount()`, where `context` carries the user, locale, router adapter and an event bus; the contract has its own semver.
- Shared-dependency policy: the shell provides React, the router and the design system as shared singletons within a declared major-version range; everything else is bundled per area.

## Component tree

```text
Shell (owned by the platform team)
  Header, Navigation, CartBadge (design system)
  RemoteRouter (route → area from the manifest)
    ErrorBoundary per area (fallback UI, error report tagged by area)
      RemoteLoader (fetch entry, check contract range, mount/unmount)
        Area app (team-owned, built and deployed on its own)
  SharedServices (auth session, analytics, feature flags, event bus)
  Sandboxed iframe for third-party widgets (reviews)
```

## Deep dives

- [37 module federation trade-offs](../chapters/part-10/37-module-federation-tradeoffs/): sharing dependencies took the demo from 390000 to 290000 bytes, and a failing remote left the host up, so the platform shares React, the router and the design system as singletons and wraps every remote in its own error boundary.
- [64 module graph and tree shaking](../chapters/part-16/64-module-graph-and-tree-shaking/): one barrel import bundled 480.3 KB against 12.0 KB, and a dual ESM/CommonJS package loaded two ways ran 2 copies of its state, so the design system publishes per-component entry points with an accurate sideEffects list and one stateful build.
- [49 deployment skew and versioning](../chapters/part-14/49-deployment-skew-and-versioning/): deleting old assets broke 44.2% of post-deploy navigations, and keeping them for the 8-hour longest session with a version poll broke 0, so every area keeps old assets for a full session and the manifest change reaches open tabs on the next navigation.
- [66 dependency graph health](../chapters/part-16/66-dependency-graph-health/): without a boundary check 57 of 104 modules fell into cycles in a year, with a layer rule plus cycle check 0, so cross-area imports are banned in CI and areas communicate only through the contract and the event bus.
- [65 monorepo and build caching](../chapters/part-16/65-monorepo-and-build-caching/): affected-only builds built 8 of 60 packages for one change and an API-keyed cache averaged 2.8, which removes the main reason teams ask for separate repositories; the split is by deploy, not necessarily by repository.
- [67 migration strategies](../chapters/part-16/67-migration-strategies/): the strangler put its first route live at sprint 1 with 17 routes in flight, and big bang shipped all 11 regressions at once, so the Angular area moves route by route behind the shell's router with per-route flags.
- [68 component API design](../chapters/part-16/68-component-api-design/): 326 of 550 breaking prop changes removed nothing, so the design system and the mount contract get API reports diffed in CI and versioned strictly.

## Accessibility and security

The shell owns focus management on route changes, the skip link and the page title, so areas do not each invent them; an accessibility check runs on every area's pages before release. Third-party widgets run in a sandboxed iframe with an origin-checked message channel, never as a federated remote, because federated code runs with the page's full authority. The remote manifest is served from the platform's own origin and entry URLs are allow-listed, so a compromised manifest cannot point the shell at an arbitrary script.

## Wrap

Split by deploy unit along product areas, with a shell that owns cross-cutting concerns and a small, versioned mount contract. Share only a few large dependencies as singletons, keep old assets for a full session, isolate failures per area and untrusted code in iframes, and enforce boundaries in CI. Track per-area bundle size, LCP and error rate, deploy frequency and lead time, and the number of duplicate dependencies per page.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Draws the shell, per-area remotes and error boundaries, and explains how routes map to areas through a manifest.
- **Senior:** Identifies duplicate framework code as the main performance risk and shares React and the design system as singletons.
- **Senior:** Keeps old assets available after deploys so open sessions keep working.
- **Staff:** Defines the mount contract and its versioning, with CI checks that block cross-area imports and breaking contract changes.
- **Staff:** Plans the Angular migration route by route behind the shell, with per-route flags and rollback.
- **Staff:** Puts third-party code in sandboxed iframes and keeps first-party areas in the page, explaining why the two differ.
- **Principal:** Questions whether 20 teams need runtime composition at all, against a modular monorepo with independent deploy pipelines, and states the conditions that tip the decision.
- **Principal:** Sets the platform team's charter: what the shell owns, which dependencies are shared and on what upgrade schedule, and how teams are measured.
- **Principal:** Names the organizational costs (shared-dependency upgrades, cross-area UX consistency, on-call ownership) and how the platform keeps them from growing with each new team.

## Red flags

- Splitting into microfrontends to fix slow builds that affected-only builds and caching would fix
- Every area bundling its own React and design system
- Cross-area imports or shared global state outside the contract
- Deleting old assets on deploy while sessions are open
- Loading third-party code as a federated remote with full page authority
- No owner for the shell, the contract or shared-dependency upgrades

## Follow-ups

1. How do you upgrade React across 20 areas when it is a shared singleton?
2. How does server rendering work when a page is composed of several areas?
3. How do two areas on one page share state such as the cart without coupling?
4. How do you test the shell against every area's current version before a release?
5. What would make you merge two areas back together?
6. How do you keep design consistent when 20 teams ship independently?
