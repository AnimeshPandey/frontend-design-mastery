# ADR 0008: A sync engine and a local database for the issue tracker, instead of a query cache

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** web platform team, issue tracker team
- **Consulted:** mobile team, API team, security, support

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

The issue tracker fetches each view when it opens and keeps results in a query cache (chapter 46). That was right for small workspaces. Customers now have up to 300,000 issues, and people expect switching views, filtering and editing to feel instant and to keep working on a flight. Every view switch shows a spinner. Edits send the whole record as the new value, which in the chapter 99 model overwrote someone else's edit 18 times and lost 21 estimate points. When the server pushes a change, the cache replaces rows, so a person's own pending edit vanished in 311 renders. Engineers keep 3 to 8 tabs open: 8 tabs open 8 live connections, so on HTTP/1.1 two of them get none, and rotating refresh tokens signed people out 1291 times in 30 days (chapter 100). A first attempt at offline support downloaded the whole workspace before the first screen, which took 8.1 s.

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (query cache, refetch on open, whole-record writes) | none | spinners on every view switch; 18 overwrites and 311 vanished edits in the model | high: complaints grow with workspace size | two-way |
| Query cache persisted to IndexedDB, with optimistic updates | low: a cache persister and mutation hooks | faster repeat visits; first visits and filters still wait on the server; conflicts unchanged | medium: two sources of truth that drift | two-way |
| A sync engine built in-house: a local database, named operations, rebasing, one leader tab | high: a sync protocol, a server change log, client storage and migrations | first view in 0.17 s; 0 overwrites; 0 vanished edits; one connection per browser (chapters 99, 100) | medium: we own a hard system for years | one-way in practice once clients depend on the local database |
| Adopt a sync engine product with its own server component | medium: integrate its server with our database and permissions | similar to building, sooner | medium to high: its data model and pace become ours | one-way in practice |

## Decision

Build a sync engine for the issue tracker, keeping the option to replace its internals with a product later behind the same client interface. The client keeps one IndexedDB database per workspace and per user (chapter 97). It bootstraps the rows the first view needs and syncs the rest in the background, in write batches of 500 so reads wait at most 11.5 ms (chapter 99). Edits are named operations with client ids; the client keeps the last confirmed server state and rebases pending operations on it whenever the server sends changes. One tab per workspace holds a Web Lock, the connection and the token refresh, sends heartbeats so others can take over within seconds, and shares changes with the other tabs (chapter 100). Field definitions come from the workspace schema with a read-only fallback for unknown field types (chapter 98). The server stays authoritative: it applies operations in order and checks permissions on each one (chapter 96). Other products keep their query caches.

## Consequences

- The API team adds a change log with cursors and an operations endpoint; integrations keep the REST API, which writes operations underneath.
- The client gains a storage layer with schema migrations, quota handling and deletion on sign-out; support gets a "reset local data" action.
- Permission changes must reach the local database: a revocation deletes the rows the user may no longer see.
- Mobile apps adopt the same operations and cursors on their own schedule; the server supports operations for the client support window (chapter 104).
- Search and filters run on the local database, so their results can differ briefly from the server's; the UI shows sync status.

## Fitness function

- A latency budget in CI and in field data: switching between two synced views renders in under 100 ms at the 75th percentile.
- A conflict test applies concurrent operations from two clients and expects no lost writes and no vanished pending edits.
- A tabs test opens 8 tabs and expects one live connection and no sign-outs across 100 token rotations.
- A dashboard tracks the age of the oldest pending operation and alerts when it exceeds 5 minutes for any client version.

## Revisit when

- A sync engine product supports our permission model and database well enough that running our own costs more than adopting it.
- Workspaces grow past what a browser can store, so partial sync must become the default rather than the exception.
- The tracker moves to real-time co-editing of issue descriptions, which needs CRDT or OT text sync on top (chapter 57).
