# Interview 37 · Design secure messaging and files for a regulated enterprise

> 45-minute frontend system design mock. Level: L6. Chapters: 136, 140, 141, 143.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Who uses it, what is regulated, devices and offline use, retention, how access ends, threat model owner |
| Estimate | 5 | Staff, messages and files, devices, offline spells, leavers and lost devices, routes and releases |
| API and client model | 5 | Sync streams with server-side rules, removals, write re-checks, key lease, version endpoint |
| Component tree | 10 | Channels, threads, files, search, offline drafts, device and session settings, admin console |
| Deep dives | 15 | Threat modeling cadence, data on devices after access ends, security headers, long-lived secrecy |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. Who uses it? → 40,000 staff of a bank and insurer, plus 3,000 contractors who come and go every month.
2. What is regulated? → Client data and health claims must stay readable only by people assigned to them, and some messages must stay secret for 15 years.
3. Which devices? → Managed laptops and phones, plus a browser app on personal devices for contractors.
4. Does it work offline? → Yes: people read and draft on flights and in branches with poor networks.
5. How does access end? → HR and the identity provider deprovision through SCIM; managers move people between client teams every week.
6. What is the retention rule? → Messages kept 7 years on the server; devices may hold only what the person may read today.
7. Who owns security review? → A central team of six reviews quarterly; product teams ship daily.
8. What is the network path? → A CDN in front of every route, then the API and a file service on separate origins.
9. Which browsers? → Current evergreen browsers; managed devices update weekly.

## Client-cost estimate

- **Messages:** 30 million a day across 200,000 channels; 20 million files, most under 5 MB.
- **Local data:** a typical person can read about 4,000 channels; a device holds their last 90 days, about 400 MB.
- **Access changes:** 1,500 team moves a week, 300 leavers a month, a few lost devices a week.
- **Offline:** most devices are offline for a few days now and then; some staff are offline for a week on trips.
- **Routes:** about 400 routes across HTML, API, files and error pages, with 300 header-relevant changes a year.

## API and client model

- `GET /sync/stream?since=:cursor` streams rows for the channels the authenticated user may read now; the server evaluates the read rule for every change and sends removals when access ends.
- `POST /sync/mutations` replays queued writes; the server checks each against current permissions, deduplicates by mutation id, and returns rejected writes so the client can keep them as drafts.
- `POST /device/lease` renews the key that unlocks the encrypted local store; the lease lasts 7 days and is refused for a deprovisioned user or a wiped device.
- `GET /files/:id` serves files from a separate origin with `Content-Disposition: attachment` and its own strict headers.
- `GET /version` returns `{ latest, minimum }` so old clients with a broken policy can be forced to update.
- Every response's security headers come from one typed policy compiled into CDN and server configuration.

## Component tree

```text
App shell (version check, lease timer, strict CSP with nonces)
  ChannelList (only channels the user may read)
  Thread (messages, reactions, attachments)
    Composer (offline queue, drafts for rejected writes)
  FileViewer (sandboxed, separate origin)
  Search (local index, purged with removals)
  OfflineBanner (lease time left, renew now before a trip)
  DeviceSettings (sessions, devices, sign out everywhere)
  AdminConsole (retention, legal hold, header policy report)
```

## Deep dives

- [143 authorization in sync engines](../chapters/part-26/143-authorization-in-sync-engines/): syncing the whole workspace left 55360.7 rows a day on each device that its user may not read, filtering only at subscribe time 891.6 for up to 359 days, and removals that purge every local copy, search index included, 1.9; deleting on logout and on a refused sync still left 48 devices readable after a week, while a 7-day key lease capped every device at 7 days for 1010 staff days offline without data; checking writes at the client's claimed time applied all 400 forged writes. So read rules run on the server for every change, removals reach every local copy, the local store is encrypted under a 7-day lease with a renew-before-travel button, and rejected offline writes come back as drafts.
- [141 security headers as code](../chapters/part-26/141-security-headers-as-code/): hand-written headers left 108 routes with a gap at the yearly audit and shared middleware 32, mostly static files and error pages; one compiled policy left 4 and a daily production scan closed each gap the next day; the scan was the only check that caught cached nonces and stripped headers, 15 days live instead of 2677. So headers come from one typed policy compiled into CDN and server config, CI fetches every response type, a production scan runs daily, and CSP tightens page by page after report-only.
- [140 post-quantum cryptography for web apps](../chapters/part-26/140-post-quantum-cryptography-for-web-apps/): waiting for defaults left 123460 private messages and 35012 health records readable while still secret; hybrid key agreement at the CDN cut that to 61801 and 14231, post-quantum TLS to the origin cut it to 3878 and 1706, and app-layer encryption to 0; hybrid key agreement added 2.3 kB and 6.4 ms per handshake, while session tokens needed no change because they expire long before any arrival date. So the CDN and the origin turn on hybrid key agreement now, and the 15-year messages get app-layer encryption with post-quantum keys.
- [136 threat modeling a frontend](../chapters/part-26/136-threat-modeling-a-frontend/): a Top 10 checklist found 19 of 40 threats while abuse cases found 29; a yearly review left new threats open 1580 threat-days, a question on every pull request 1137 with 9 never seen, and sessions triggered when a change crosses a trust boundary 679. So the central team runs boundary-triggered sessions with abuse cases, and fixes are ordered by expected loss per engineer-day, not by the pen test's list.

## Accessibility and security

The offline banner states the lease time left in words and offers a renew button reachable by keyboard; a lease that expires mid-flight explains what happened and keeps drafts. Drafts from rejected writes are announced and listed in one place, with a clear action for each. File previews run on a separate origin in a sandbox, and no third-party script runs on any page. Search results never show a channel the person lost access to, because the index is purged with the rows.

## Wrap

Move the read boundary to the server and make removals reach every local copy, bound the life of data on devices with a key lease, re-check every write on the server, compile one header policy and scan production daily, and encrypt the long-lived secrets against future quantum attacks now. Watch rows on devices outside the read rule (target zero), lease lockouts per month, drafts created by rejected writes, header gaps found by the scan, and threats found per modeling session.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds the composer's offline queue and the drafts view for rejected writes.
- **Senior:** Builds the offline banner, lease countdown and renew-before-travel flow accessibly.
- **Senior:** Adds a CI test that fetches every response type and checks its headers.
- **Staff:** Designs server-side read rules, removals and the purge of derived local copies.
- **Staff:** Designs the encrypted local store and its key lease with the identity team.
- **Staff:** Designs the typed header policy, its compiler for CDN and server, and the production scan.
- **Principal:** Sets the lease length with compliance and the business, weighing lost devices against staff offline.
- **Principal:** Decides which data needs post-quantum protection now and funds the migration.
- **Principal:** Sets the threat modeling cadence so a central team of six keeps up with daily releases.

## Red flags

- Syncing every channel to every device and hiding them in the UI
- Logout as the only way data leaves a device
- Server applying writes because the client checked permissions
- Security headers configured in a CDN dashboard by hand
- "We'll switch to post-quantum when the standards settle" for data secret for 15 years
- A yearly threat model for a product that ships daily

## Follow-ups

1. A contractor is removed from a client team while offline on a flight. Walk through what their device does.
2. How would you handle legal hold, where data must be kept but the person must not read it?
3. Search is slow after a large removal. How would you purge the index without blocking the UI?
4. A CDN change strips the CSP from error pages on Friday night. How is it caught and by whom?
5. How do you encrypt messages that must stay secret for 15 years without breaking server-side search?
6. What would you show an auditor to prove that devices hold only what people may read?
