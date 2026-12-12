# Interview 25 · Design an issue tracker that feels instant

> 45-minute frontend system design mock. Level: L6. Chapters: 96, 97, 98, 99, 100.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Workspace size, offline, custom fields, permissions, how many tabs people keep open |
| Estimate | 5 | Issues per workspace, bytes per issue, changes per second, first-view budget, local storage size |
| API and client model | 5 | Bootstrap, sync, mutation, schema and permission endpoints; the local database and the pending queue |
| Component tree | 10 | Shell, sync engine, tab bridge, list and board views, issue detail, command menu |
| Deep dives | 15 | Bootstrap and sync, rebasing pending edits, one leader tab, custom fields, permissions and tenants |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. Who uses it? → Software teams at about 4,000 organizations; the largest workspace has 300,000 issues and 2,000 members.
2. What must feel instant? → Opening any view, switching issues, filtering and every edit: under 100 ms, with no spinner after the first load.
3. Does it work offline? → Reading and editing for a few hours, for example on a flight, then syncing when back online.
4. How fast must others' changes appear? → Within a second or two.
5. Are there custom fields? → Each workspace defines its own fields, field types and required rules per team.
6. What permissions exist? → Private teams and private issues, guests who see only invited projects, and admins who can revoke access at any time.
7. Do people belong to several workspaces? → Often, and they switch between them during the day.
8. How many tabs do people keep open? → Engineers keep 3 to 8 tabs of the tracker open all day, often alongside the desktop app.
9. Which clients exist? → Web, a desktop app and mobile apps; mobile versions lag weeks behind.
10. Who else writes issues? → Git hosts, chat tools and scripts create and update issues through the API while people edit them.

## Client-cost estimate

- **Workspace size:** 300,000 issues at about 250 bytes of indexed fields each is 75 MB. Downloading that before the first screen is not an option, so the client loads the first view first and syncs the rest in the background.
- **Local writes:** the background sync writes tens of thousands of rows into IndexedDB. One transaction per row is far too slow and one huge transaction blocks reads, so rows go in batches of a few hundred.
- **Change rate:** 2,000 members and the integrations produce a few changes a second per workspace at peak; each client receives only the changes for rows it holds.
- **Tabs:** 8 tabs each holding a live connection would use every HTTP/1.1 connection to the host; one leader tab syncs for all of them.
- **Rendering:** list views virtualize 10,000 rows; filters run against the local database, not the server.

## API and client model

- `GET /sync/bootstrap?workspace=…&view=…` returns the rows the first view needs and a sync cursor.
- `GET /sync/changes?after=…` streams changes after the cursor, over server-sent events or a WebSocket.
- `POST /sync/mutations` sends a batch of named operations (`issue.setStatus`, `issue.addLabel`, `issue.incrementEstimate`), each with a client id so a retry is never applied twice.
- `GET /workspaces/{id}/schema` returns field definitions, field types and rules with a version number.
- `POST /authz/check` checks every permission a screen needs in one batch and returns a consistency token.
- Client state: one IndexedDB database per workspace with rows by table, the last confirmed server state, the queue of pending operations, the cursor, the schema version, and permissions with the token they were computed at.

## Component tree

```text
AppShell (workspace switcher, sync status, offline banner)
  SyncEngine (leader tab only: connection, cursor, mutation queue, batched IndexedDB writes)
  TabBridge (Web Lock for leadership, heartbeats, BroadcastChannel to the other tabs)
  Sidebar (teams, projects, saved views)
  ViewRouter
    ListView (virtualized rows; grouping and filters run on the local database)
    BoardView (columns by status, drag or keyboard to move)
  IssueDetail
    FieldRenderer (a widget per field type from the workspace schema; read-only fallback)
    ActivityFeed (comments and history)
  CommandMenu (search the local index, run operations by keyboard)
```

## Deep dives

- [99 sync engines and client databases](../chapters/part-21/99-sync-engines-and-client-databases/): downloading the whole workspace first showed the first screen after 8.1 s while loading the first view first took 0.17 s; sending new values overwrote someone else's edit 18 times while sending operations never did; replacing rows on each change made your own edit vanish in 311 renders against 0 when pending edits are rebased on the server's state. So the tracker bootstraps the first view, syncs the rest in batches of 500 (1.15 s, reads waiting at most 11.5 ms), sends operations and rebases what is still pending.
- [100 cross-tab coordination](../chapters/part-21/100-cross-tab-coordination/): 8 uncoordinated tabs opened 8 streams, so on HTTP/1.1 2 tabs got none; rotating refresh tokens signed people out 1291 times in 30 days without coordination; a frozen leader stopped updates for 27.9 min unless the others stole its lock after missed heartbeats (6.3 s). So one tab per workspace holds a Web Lock and the connection, sends heartbeats, refreshes tokens under the lock, and the other tabs read the shared database.
- [98 metadata-driven applications](../chapters/part-21/98-metadata-driven-applications/): failing on an unknown field type broke 389 of 2000 screens and skipping it while saving the whole record wiped 1367 values, while negotiating capabilities broke nothing. So clients send the field types they know, show unknown ones read-only, and send only the fields that changed.
- [96 authorization in the UI](../chapters/part-21/96-authorization-in-the-ui/): one check per button took 2789 ms and one batch 86 ms; a 5-minute decision cache left controls up for 73.2 s after a revocation, against 0.3 s for a pushed one. So permissions are checked once per screen, revocations are pushed and delete the rows the user may no longer see from the local database, and the server checks every operation.
- [97 multi-tenant SaaS front ends](../chapters/part-21/97-multi-tenant-saas-frontends/): cache keys without the tenant showed another tenant's rows in 9231 of 28062 renders, and a tenant kept in a cookie sent 384 of 3926 writes to the wrong tenant with two tabs open. So the workspace is in the URL, each workspace gets its own local database, and every operation names its workspace.

## Accessibility and security

List and board views are fully keyboard-operable: arrow keys move between issues, shortcuts change status, and focus returns to the row after a dialog closes. Moving a card has a keyboard and menu alternative to dragging. Sync status changes are announced politely, and only when the app goes offline or comes back. The local database is per workspace and per user and is deleted on sign-out; rows a revocation hides are deleted from it. Tokens never go into IndexedDB. Custom field values render as text, never as HTML, and mutations are authorized on the server whatever the client shows.

## Wrap

Load the first view first and sync the rest in the background; send operations, not values; keep pending edits and rebase them on the server's state; let one leader tab per workspace sync for all of them, with heartbeats and a lock for token refresh; render custom fields from the schema with a read-only fallback; check permissions per screen and push revocations; keep one database per workspace. Watch time to first view, sync lag at the 95th percentile, the age of the oldest pending operation, rebase conflicts, leader failovers, IndexedDB quota errors and permission-check latency.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds view-first loading on a local database, with virtualized lists that filter locally.
- **Senior:** Sends named operations, shows pending edits at once, and rebases them on the server's state.
- **Senior:** Coordinates tabs with one leader and a shared database, and refreshes tokens under a lock.
- **Staff:** Defines the sync protocol: cursors, operations with client ids, schema versions, and how clients weeks behind are handled.
- **Staff:** Designs partial sync and permissions together: what a revocation deletes locally, and how quickly.
- **Staff:** Plans local storage: quotas, eviction, one database per workspace, and migrations of the local schema.
- **Principal:** Decides whether to build a sync engine or adopt one, and what either commits the company to for years.
- **Principal:** Sets the contract with integration and mobile teams: which operations exist, how they are versioned, and the support window.
- **Principal:** Chooses where strong consistency is required (permissions, billing) and where eventual consistency is fine, and owns that trade-off.

## Red flags

- Downloading the whole workspace before showing anything
- Sending whole records as the new value
- Replacing local rows with server rows and losing pending edits
- Every tab holding its own connection and refresh timer
- One local database shared by every workspace
- Hidden buttons as the only permission check

## Follow-ups

1. How would search work offline across 300,000 issues?
2. What happens when an admin moves an issue into a team the user cannot see?
3. How do you migrate the local database when its schema changes?
4. How would you show that someone else is editing the same issue?
5. What does the app do when IndexedDB is unavailable or over quota?
6. How would the desktop app share the same sync engine?
