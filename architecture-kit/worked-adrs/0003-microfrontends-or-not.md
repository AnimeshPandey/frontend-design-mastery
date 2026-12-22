# ADR 0003: A modular monolith, not runtime microfrontends

- **Status:** accepted
- **Date:** 2026-12-11
- **Deciders:** engineering directors, web platform team
- **Consulted:** six product-area team leads

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Six product-area teams ship one SPA from one repository with one deploy. The teams are organised by layer: components, state, pages and API clients. Releases queue behind each other, and teams ask for independent deploys. The chapter 86 model of our pull-request history shows 78% of pull requests need two or more teams, which is the real source of waiting. Runtime composition has costs of its own. Federated remotes that share dependencies load 290000 bytes against 390000 bytes isolated, but every shared version becomes a coupling point (chapter 37). And when old assets are deleted on deploy, 44.2% of post-deploy navigations fail (chapter 49).

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (one SPA, layer teams, one deploy) | none | 78% of pull requests cross teams | medium: lead time keeps growing | two-way |
| Modular monolith: stream-aligned teams, enforced boundaries, platform releases | medium: re-slice ownership, boundary checks | 25% cross teams after re-slicing, 9% with versioned platform releases (chapter 86) | low | one-way: re-slicing ownership affects every team (chapter 84) |
| Module federation microfrontends | high: runtime contracts, shared-dependency policy | independent deploys; 100 KB saved only if versions stay aligned | high: version skew, failures at runtime instead of build time | one-way once teams depend on it |
| Iframe composition | medium | strong isolation (chapter 36) | high: duplicated runtime, focus, routing and accessibility across frames | two-way |

## Decision

Re-slice ownership into stream-aligned teams that own their product area end to end, plus a platform team that owns the design system, HTTP client, router and i18n as versioned packages. Boundaries are enforced in CI (chapter 66). We stay with one deploy, made frequent and safe by affected-only builds (chapter 65) and flags (chapter 50). We give up fully independent deploys. They solve a problem that ownership solves more cheaply.

## Consequences

- Most changes need one team, so review queues shrink.
- The platform team carries release work and version skew for shared packages.
- One deploy pipeline must stay fast. The build-cache work in ADR 0004 is a prerequisite.
- Ownership files and the org chart must match; a quarterly check compares them.

## Fitness function

- Cross-team pull-request rate from repository history, reported monthly, target under 15% (chapter 86).
- Zero dependency-layer violations and zero cycles in CI (chapter 66).
- Old assets kept for at least the longest session (8 hours): zero failed navigations after deploy (chapter 49).

## Revisit when

- A product area needs a release cadence or runtime the shared deploy cannot give, for example a separately acquired product.
- The cross-team rate stays above 15% after the re-slice, which means the boundaries are wrong rather than the deploy model.
