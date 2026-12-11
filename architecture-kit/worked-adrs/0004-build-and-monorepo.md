# ADR 0004: One monorepo with affected-only builds and a remote cache

- **Status:** accepted
- **Date:** 2026-12-11
- **Deciders:** web platform team
- **Consulted:** developer experience group, finance (CI spend)

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Sixty packages live in separate repositories and publish to a registry. A change to a shared utility needs a chain of releases, and CI rebuilds every package on every commit. A full rebuild takes 2127 s on one worker and 308 s on 8 workers. No number of workers beats the 202 s critical path (chapter 65). Engineers wait for 40% of a run. At 60 engineers and 5 runs a day, cutting CI from 24 to 9 minutes is worth $15,000 a week (chapter 85). Bundles also carry dead weight: one barrel import pulls in 480.3 KB where a direct import needs 12.0 KB (chapter 64).

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (polyrepo, publish everything) | none | 60 builds a commit | low | two-way |
| Monorepo with affected-only builds | medium: move repositories, one toolchain | 6.5 builds a commit | low | two-way, with effort |
| Monorepo, affected-only, remote cache keyed on each package's public API | medium plus cache infrastructure ($40,000 build, $1,200 a week) | 2.8 builds a commit, 95.3% skipped, 55 s against 308 s; pays back in week 5 | medium: cache poisoning, key mistakes | two-way |

## Decision

Move to one monorepo with affected-only builds and a remote cache keyed on each package's public API. An internal change rebuilds 1 package instead of 8; an API change rebuilds 6 (chapter 65). Add dependency checks so the graph stays healthy (chapter 66), and ban barrel imports in application code (chapter 64). We give up per-repository autonomy over tooling.

## Consequences

- Cross-package changes land in one pull request; the chain of releases disappears.
- One toolchain for everyone. The platform team owns upgrades and the cache.
- The cache must be locked down: only CI writes to it, and keys include the toolchain version.
- Payback depends on how long engineers actually wait. If they wait for 20% of a run, payback slips to week 9. We measure wait time before and after (chapter 85).

## Fitness function

- CI duration p50 and p90 per pull request, and remote-cache hit rate, with an alert when the hit rate drops below 80% for a week.
- Zero dependency-layer violations and zero cycles. Unchecked, the model reached 11 violations and 57 of 104 modules in cycles in a year (chapter 66).
- An entry-bundle budget per app, with the import graph diffed on every pull request (chapters 55, 64).

## Revisit when

- The repository passes the size at which the version-control host or local tooling slows down, for example clone time over 10 minutes.
- An external package must ship on its own cadence to outside consumers.
