# ADR 0014: Devices hold only the rows their user may read, and revocation removes them

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** web platform team, sync infrastructure team
- **Consulted:** security, identity platform team, compliance, customer support, accessibility lead

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements. It follows ADR 0008, which chose the sync engine.

## Context

ADR 0008 moved the issue tracker onto a sync engine with a local database on every device. The first release synced each workspace whole and hid rows in the UI by project membership. In the chapter 143 model, that left 55360.7 rows a day on each device that its user may not read, and a customer's security review found closed projects' issues on a contractor's laptop after the contract ended. People move between projects weekly, leavers are deprovisioned through SCIM (chapter 120), and some devices are lost. Our offline promise matters to customers: people use the app on flights and in sites with no network. Writes made offline are applied as the client sends them.

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (sync the whole workspace, hide rows in the UI) | none | 55360.7 rows a day per device that its user may not read | high: fails customer security reviews | two-way |
| Server-side read rules evaluated when a client subscribes | medium: rules in the sync service | 891.6 rows a day, kept for up to 359 days after a person leaves a project (chapter 143) | medium | two-way |
| Server-side rules re-evaluated on every change, with removals that reach the database, search index and file cache | medium: removal operations and a purge of derived copies | 1.9 rows a day, only on devices that were offline when access ended | low for online devices | two-way |
| Plus deletion when the server refuses a sync, and the local store encrypted under a 7-day key lease | high: encrypted storage, lease endpoint, offline UX | readable data after access ended cut from 26666 device-days to 456, and no device readable after a week; 1010 staff days a year offline without data | low | two-way: the lease length is a setting |
| Same with a 1-day lease | high | 137 device-days, at 17575 staff days offline without data | medium: breaks the offline promise | two-way |

## Decision

The sync service evaluates read rules on the server for every change, keyed by the authenticated user, and a device receives only rows its user may read now. When access ends, the service sends removals, and the client deletes the rows and every derived copy: search index entries, cached files, thumbnails and persisted UI state. When the server refuses a sync because the session or user was revoked, the client deletes its local store. The local store is encrypted under a key the client renews through `POST /device/lease`; the lease lasts 7 days, and a person going offline for longer can extend it once, up to 30 days, from the app before they leave. Every write a client sends is checked on the server against current permissions, never against the client's check or its timestamp; rejected writes return to the client, which keeps them as drafts the person can copy elsewhere or send for approval. We give up instant offline access after more than 7 days without a network, unless extended, and accept the cost of maintaining read rules as a tested authorization layer.

## Consequences

- Read rules become the authorization layer for reads; they get the same review, tests and audit log as the API.
- Search, counts and offline views cover only rows the user may read, and product copy says so.
- The client needs a purge path for every place it stores data, and a test for each.
- Support gets a view of a device's lease and last sync, and can end a lease.
- Drafts from rejected writes need UI, with an approval path for project owners.
- The first sync after a large permission change can remove many rows; the client purges in the background without blocking the UI.

## Fitness function

- A test signs in as a user in one project and asserts the local database, search index and file cache hold no row from any other project.
- A test removes a user from a project while their client is online and expects every local copy gone within one sync.
- A test revokes a user while their client is offline, advances the clock past the lease and expects the local store unreadable.
- A test replays a queued write after the author lost access, with a back-dated timestamp, and expects it rejected and returned as a draft.
- A weekly report counts lease lockouts, extensions and drafts created by rejected writes, and alerts when lockouts rise.

## Revisit when

- Customers ask for offline periods longer than 30 days, for example ships or remote sites.
- Device management covers every device, so remote wipe can replace the lease on managed devices.
- The sync engine gains native support for removals of derived data, so our purge code can go.
