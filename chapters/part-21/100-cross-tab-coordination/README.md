# 100 · Many Tabs, One User

> Level: L5 · Part 21 · Builds on: 28, 73, 80

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/100-cross-tab-coordination/).
<!-- casebook:end -->

## The problem

People who live in a product keep it open in many tabs: an inbox, three issues, a dashboard, a document. Each tab is a full copy of the app, and by default each acts as if it were alone. In the model, one person keeps 8 tabs open:

- **Eight live streams.** Each tab opens its own server-sent event stream. Without HTTP/2, a browser allows only six connections per origin, a limit MDN's EventSource page warns about. So 2 tabs never receive updates, and every tab's fetches get none of the 6 connections.
- **Eight sounds.** Each tab plays the notification sound, 8 per message.
- **Sign-outs.** Each tab refreshes the access token when it expires, every 15 minutes. With refresh-token rotation each refresh token works once. When two tabs refresh within 150 ms of each other, the second presents a spent token, the server treats that as theft and revokes the session. That signed the person out 1291 times in 30 days, out of 2,880 token expiries.

## How it works

![Diagram: tabs, then leader lock, then shared channel](diagram.svg)

**Let one tab, or one worker, talk to the server.** `connections`, `sounds` and `signOuts` compare four strategies:

- **No coordination:** 8 streams, 8 sounds per message, 1291 sign-outs.
- **BroadcastChannel between tabs:** tabs tell each other what they did ("I played m1", "I am refreshing"). In the model, messages take 1-30 ms to reach a busy tab, so tabs that act within that window still collide: 3.34 sounds per message and 182 sign-outs. Every tab still holds its own stream.
- **Web Locks leader election:** every tab calls `navigator.locks.request("leader", ...)` and keeps the callback's promise pending. The browser grants the lock to one tab and queues the rest. The leader alone opens the stream and relays events over a BroadcastChannel. Token refreshes run under a second lock, so a tab that wants to refresh waits, then reads the new token. The result is one stream, 5 connections left for fetches, one sound per message and no sign-outs.
- **A SharedWorker:** one worker shared by every tab of the origin holds the stream and the token. Same numbers, no election, but Chrome for Android only turned SharedWorker on in version 148 (May 2026), so older Chrome-based Android browsers lack it.

**Plan for the leader going away.** `gap` replays 500 departures of the leader tab over a month:

- **Closing.** When a tab closes, the browser releases its lock at once. The next tab in the queue takes over and reconnects in 0.3 s.
- **Freezing.** Browsers freeze or discard background tabs to save power and memory (Chrome's Page Lifecycle API). Chrome's own freezing policy skips a tab that holds a Web Lock, but a tab that is frozen anyway keeps its lock while running no code. Waiting for the lock left the other tabs without updates for 27.9 minutes on average, and 60 minutes at worst.
- **Stealing.** Followers can watch a heartbeat, a message every 2 s on the BroadcastChannel, and after 3 missed beats request the lock with `steal: true`. That failed over in 6.3 s. The old leader's code is not interrupted. The specification rejects its lock's released promise with an `AbortError`, and when it thaws it must take that as the signal to close its stream and step down.
- **A SharedWorker** does not depend on any one tab, so a tab closing or freezing never interrupts it.

**More tabs, more trouble.** Section 3 grows the uncoordinated app from 1 tab to 12. Sign-outs rise from 0 with one tab to 400 with two and 1291 with eight, and from the seventh tab on, streams stall. HTTP/2 lifts the six-connection limit for server-sent events, but not the duplicated work.

## The code

- [`STRATEGIES`, `connections`, `sounds`, `signOuts`](cross-tab-coordination.ts): streams, duplicate sounds and refresh races under four strategies
- [`FAILOVERS`, `losses`, `gap`](cross-tab-coordination.ts): what happens when the leader tab closes or freezes

## Run it

```bash
npx tsx chapters/part-21/100-cross-tab-coordination/demo.ts
npx vitest run 100-cross-tab-coordination
```

<!-- demo-output:start -->
```text
MODEL: one person with 8 tabs of the same app open, each wanting live updates, notifications and a fresh access token
[1/3] Eight tabs: server-sent event streams over HTTP/1.1, 1,000 messages, and 30 days of 15-minute access tokens with rotating refresh tokens
strategy                       realtime streams  tabs with no stream  HTTP/1.1 connections left for fetches  sounds per message  sign-outs from refresh races
-----------------------------  ----------------  -------------------  -------------------------------------  ------------------  ----------------------------
no coordination                8                 2                    0                                      8.00                1291
BroadcastChannel between tabs  8                 2                    0                                      3.34                182
Web Locks leader election      1                 0                    5                                      1.00                0
a SharedWorker                 1                 0                    5                                      1.00                0
[2/3] The leader tab goes away: 500 times over a month, 85% closed and 15% frozen for 1-60 minutes
failover                                    updates stop after a close  updates stop after a freeze  longest gap  updates delayed (one every 10 s)
------------------------------------------  --------------------------  ---------------------------  -----------  --------------------------------
Web Locks, wait for the lock                0.3 s                       27.9 min                     60.0 min     12240
Web Locks, steal after 3 missed heartbeats  0.3 s                       6.3 s                        6.3 s        0
a SharedWorker                              0.0 s                       0.0 s                        0.0 s        0
[3/3] How the count of tabs changes things without coordination
tabs  realtime streams  tabs with no stream  connections left for fetches  sign-outs in 30 days
----  ----------------  -------------------  ----------------------------  --------------------
1     1                 0                    5                             0
2     2                 0                    4                             400
4     4                 0                    2                             765
6     6                 0                    0                             1085
8     8                 2                    0                             1291
12    12                6                    0                             1702

RESULT: 8 uncoordinated tabs open 8 streams, so on HTTP/1.1 2 tabs get none and fetches get 0 of 6 connections; a leader tab or a SharedWorker uses 1 and plays 1 sound per message instead of 8
        BroadcastChannel alone still played 3.34 sounds per message, because tabs hear each other a few milliseconds late
        rotating refresh tokens signed the person out 1291 times in 30 days with no coordination and 182 with BroadcastChannel; refreshing under a lock, never
        a frozen leader that keeps its lock stops updates for 27.9 min on average; stealing the lock after missed heartbeats, 6.3 s; a SharedWorker, 0
```
<!-- demo-output:end -->
## Trade-offs

A leader tab is plain code that works wherever Web Locks do, but it adds a hop: events reach other tabs through a BroadcastChannel, and the browser can slow or freeze the leader's tab. A SharedWorker is the cleaner owner for a connection and a token. It is also a separate script to build, debug and version, and an old worker can outlive a deploy while new tabs expect a new protocol (chapter 49). Heartbeats trade failover time against false alarms: a short timeout steals from a leader that is only busy or throttled, and once a tab has been hidden for 5 minutes Chrome may run its repeating timers only once a minute. The Notification API's `tag` collapses duplicates at the operating-system level, but sounds, badges and in-app toasts still need one place that decides.

**Model limits:** messages that reach every tab within 50 ms, BroadcastChannel delivery of 1-30 ms, token timers that fire within 2 s of each other, a refresh token that is never accepted twice (no grace period), a fixed 0.3 s reconnect, freezes of 1-60 minutes, and no HTTP/2.

## How it's done in production

- [MDN: Web Locks API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) and [LockManager.request()](https://developer.mozilla.org/en-US/docs/Web/API/LockManager/request): named locks shared by an origin's tabs and workers, the request queue, `ifAvailable` and `steal`
- [W3C: Web Locks API](https://w3c.github.io/web-locks/): what happens to a lock that is stolen
- [MDN: BroadcastChannel](https://developer.mozilla.org/en-US/docs/Web/API/BroadcastChannel): messages between same-origin tabs
- [MDN: SharedWorker](https://developer.mozilla.org/en-US/docs/Web/API/SharedWorker): one worker shared by every tab of an origin
- [MDN: EventSource](https://developer.mozilla.org/en-US/docs/Web/API/EventSource): server-sent events, and the six-connection limit without HTTP/2
- [Chrome: Page Lifecycle API](https://developer.chrome.com/docs/web-platform/page-lifecycle-api): when tabs are frozen and discarded
- [RFC 9700: OAuth 2.0 security best current practice](https://www.rfc-editor.org/rfc/rfc9700.html): refresh token rotation and reuse detection
- [MDN: Notification.tag](https://developer.mozilla.org/en-US/docs/Web/API/Notification/tag): replacing a notification instead of stacking a duplicate

## Interview angle

1. A user with 8 tabs open says some tabs never update. Why? *Hint:* Eight server-sent event streams over HTTP/1.1 against six connections per origin; two tabs get none. *Follow-up:* What changes with HTTP/2?
2. Why do people with many tabs get signed out? *Hint:* Rotating refresh tokens work once; two tabs refreshing together look like theft, 1291 times in 30 days in the model. *Follow-up:* How would you refresh tokens safely across tabs?
3. How would you choose one tab to hold the connection? *Hint:* `navigator.locks.request` on a shared name; the browser grants one tab and queues the rest. *Follow-up:* How do the other tabs get the events?
4. Why isn't BroadcastChannel enough on its own? *Hint:* Tabs hear each other milliseconds late, so 3.34 sounds per message still played. *Follow-up:* Where would a lock fit in?
5. The leader tab is frozen. What happens? *Hint:* It keeps the lock; waiting left followers without updates for 27.9 minutes on average. *Follow-up:* How does the old leader learn it lost the lock?
6. A leader tab or a SharedWorker? *Hint:* A worker survives any tab closing or freezing; a leader tab works wherever Web Locks do. *Follow-up:* How do you ship a new version of a SharedWorker safely?
7. How do you stop duplicate notifications? *Hint:* One place decides, plus a notification `tag` so the operating system replaces rather than stacks. *Follow-up:* Which tab should play the sound?
8. How would you test cross-tab behaviour? *Hint:* Several pages in one browser context, then close, freeze and reload them in turn. *Follow-up:* How would you freeze a page in a test?

## Red flags

- A realtime stream opened by every tab
- Token refresh in every tab with no lock
- Leader election by timestamps in localStorage
- A leader that keeps its stream after its lock was stolen
- No heartbeat or steal path for a frozen leader
- Notification sounds played by every tab that receives the message

## Challenges

1. **`electLeader`**: replay tabs opening, closing and stealing a lock, and return the leader after each event. Follow Web Locks queue semantics: the first request holds the lock and the rest wait in order; a closing tab leaves the queue or hands the lock to the next waiter; a steal takes the lock at once, and the old leader requests again at the back of the queue.
2. **`dedupe`**: given notifications as each tab received them, ids already shown, and how long a claim takes to reach other tabs, return the notifications actually shown. A tab sees its own claims at once and other tabs' claims after the delay; ties in time go to the tab whose name sorts first.

```bash
npx vitest run --config vitest.challenges.config.ts 100-cross-tab-coordination
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-21/100-cross-tab-coordination).

## Go further

- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): the stream the leader holds
- [Chapter 73](../../part-17/73-oauth-oidc-pkce-for-spas/) (OAuth, OIDC and PKCE for SPAs): access tokens, refresh tokens and rotation
- [Chapter 80](../../part-18/80-prefetch-prerender-and-bfcache/) (prefetch, prerender and bfcache): page lifecycle, including pages frozen in the back/forward cache
- [Chapter 99](../99-sync-engines-and-client-databases/) (sync engines and client databases): a sync connection and a local database, which one tab or worker can run for every tab
