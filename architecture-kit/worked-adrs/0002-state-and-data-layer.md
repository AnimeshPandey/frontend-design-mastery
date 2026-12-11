# ADR 0002: Server state in a query cache, client state where it is used

- **Status:** accepted
- **Date:** 2026-12-11
- **Deciders:** front-end architecture group
- **Consulted:** every feature team lead

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Every API response is copied into one global store, and screens also keep their own copies. In the chapter 42 model, duplicated copies of the same data drifted apart 4 times over 40 actions, and after 39 actions the screen disagreed with the data. Mutations refresh data by hand. With no invalidation, 8 of 12 screens showed stale data after a write; refetching everything after each write cost 240 requests (chapter 46). The order list makes 51 backend calls for 50 orders (chapter 47).

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (global store holds server data) | none | 4 desyncs per 40 actions; stale screens after writes | high: bugs keep coming | two-way |
| Query cache with tag invalidation, local client state | medium: migrate screen by screen | 0 stale screens with 58 refetches; 8 simultaneous mounts make 1 request (chapter 46) | low | two-way per screen |
| Normalised entity cache | high: schema for every entity | 1 write updates every list (chapter 9) | medium: cache logic becomes a second backend | one-way once lists depend on it |
| Fine-grained signals store for everything | high | 1 effect run per leaf change against 1000 renders (chapter 43) | medium: solves rendering cost, not freshness | two-way |

## Decision

Server data lives only in a query cache keyed by request, and each mutation names the tags it invalidates. Client state (form drafts, open panels) stays in the component or in a small store for genuinely shared UI state. Data that can be computed from other data is derived, not stored (chapter 42). The order list gets a batched endpoint behind the BFF (chapter 47). We give up one place to inspect every value. The query cache's devtools replace it.

## Consequences

- Screens stop disagreeing with each other: one owner per value.
- Every mutation must declare its tags; a missing tag shows up as a stale screen, so tests check the invalidation map.
- The global store shrinks to UI state; the team owning it reviews additions.
- A normalised cache stays possible later for the few entities that appear in many lists. This decision does not rule it out.

## Fitness function

- A lint rule fails any pull request that writes an API response into the global store.
- An end-to-end test counts requests per mutation and fails above 10, so over-invalidation is caught before it becomes 240.
- Duplicate-request count per page load from field telemetry, with an alert when it grows week over week (chapter 52).

## Revisit when

- More than 5 lists show the same entity and edits must appear in all of them at once. Then reconsider the normalised cache.
- The app needs offline writes, which bring sync and conflicts (chapter 33).
