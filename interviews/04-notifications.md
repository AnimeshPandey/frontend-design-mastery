# Interview 04 · Design a notifications panel

> 45-minute frontend system design mock. Chapters: 01, 08, 09, 10, 21, 28. Paired design: [designs/04-notifications](../designs/04-notifications/).

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | In-app and push, grouping, read state, realtime |
| Estimate | 5 | Burst rate, UI updates, announcements |
| API and client model | 5 | Cursor list, read endpoint, event stream |
| Component tree | 10 | Bell, panel, list, live region |
| Deep dives | 15 | Coalescing, optimistic read, aborts, announcements, reconnect |
| Wrap | 5 | Badge math, polling fallback, metrics |

## Clarifying questions

1. What surfaces notifications? → An in-app bell with an unread badge, plus optional web push.
2. How are they grouped? → By actor and object, for example "Ada and 4 others liked your post".
3. What does reading do? → Opening an item marks it read, and there is a "mark all read" action.
4. How fresh must they be? → New items within a couple of seconds through a server push stream.
5. How bursty is it? → A launch event can produce about 50 events per second for a user.
6. What happens offline? → Show the last known list, queue read actions and sync on reconnect.
7. Who can see them? → Only the signed-in user; the stream is authenticated.
8. Is there a badge cap? → The badge shows up to 99 and then 99+.
9. How long do items live? → 90 days, with older ones loaded by cursor.

## Client-cost estimate

- **Burst:** 50 events per second would trigger 50 renders per second if each event painted, so coalesce into batches of about 100 ms: roughly 10 updates per second at most.
- **DOM:** the panel shows about 10 rows at a time, and the list is virtualized once it passes a few hundred items.
- **Announcements:** a screen reader cannot absorb 50 messages per second, so announce one coalesced unread count per batch.
- **Store:** notifications are entities by id, so a read action updates the row and the badge from the same data.

## API and client model

- `GET /notifs?cursor=` returns `{ items, nextCursor, unreadCount }`.
- `POST /notifs/read` marks `{ ids }` or everything read and is idempotent.
- The server stream sends `notif` events with ids over SSE or WebSocket, and the client replays from the last event id after a drop.
- Client state: a normalized store, a coalescing buffer, an optimistic queue for read actions and the last applied event id.

## Component tree

```text
BellButton (badge = unread count)
  NotificationsPanel
    VirtualList
      NotificationRow (actor group, text, read state)
    StatusRegion (polite live region: "5 unread notifications")
CoalescingBuffer -> EntityStore -> OptimisticRead
```

## Deep dives

- [01 debounce and throttle](../chapters/part-01/01-debounce-throttle/): 200 events collapse to 1 call with a 300 ms debounce against 21 for a 100 ms throttle, so a short debounce coalesces a burst into one UI update.
- [10 optimistic UI](../chapters/part-02/10-optimistic-ui/): an optimistic read paints at 0 ms against 200 ms for a pessimistic one, and a failed request restores the exact snapshot.
- [08 abort, races and stale results](../chapters/part-02/08-abort-races-and-stale/): 1 request is aborted and 0 remain in flight, so rapid read and unread toggles cancel the superseded server calls.
- [21 accessible patterns](../chapters/part-04/21-accessible-patterns/): a polite live region recorded 2 announcements for the scripted flow, so announce the settled count and not every raw event.
- [28 realtime transport](../chapters/part-06/28-realtime-transport/): 20 drops cost 20 opens without backoff and 4 with it, and an SSE replay delivered the 2 missed events, so reconnect with jitter and Last-Event-ID.

The design demo coalesces a burst of 50 events at 50 per second into 5 visible rows with 1 UI update, rolls back a failed read, and aborts 7 of 8 rapid toggles.

## Accessibility and security

Use a polite live region for the unread count and announce rollbacks. Make the bell a real button with an accessible name that includes the count, and keep focus in the panel when items update. Notification text can come from other users, so render it as text. Authenticate the stream, refresh the token before it expires because a socket outlives its credential, and never put tokens in the URL of an SSE connection.

## Wrap

Compute the badge from the store, not from a separate counter, so optimistic reads and server events cannot disagree. Fall back to polling with backoff if the stream is blocked, and never poll every second forever. Track delivery latency, coalescing ratio, rollback rate and stream reconnects.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Keeps one realtime connection, merges pushed events into a normalized list and marks read optimistically.
- **Senior:** Announces only the unread count change politely, not every event, and makes the panel keyboard-operable.
- **Senior:** Handles reconnect with a cursor so no event is lost or shown twice.
- **Staff:** Defines one event schema and delivery contract that every product team publishes to.
- **Staff:** Plans fan-out limits and batching so a burst from one team cannot flood every user.
- **Staff:** Owns delivery metrics: time from event to badge, missed and duplicate deliveries.
- **Principal:** Decides between in-app, push and email channels as one preference system rather than three.
- **Principal:** Weighs a shared notification service against per-team implementations by cost and coupling.
- **Principal:** Sets the policy for notification volume per user, because attention is the scarce resource.

## Red flags

- Announcing every raw event to screen readers
- Rendering once per incoming event during a burst
- A badge counter that can drift from the list
- Polling every second with no backoff
- No rollback when marking read fails

## Follow-ups

1. How do you group "and 4 others" without losing the individual events?
2. What does "mark all read" do to items that arrive while the request is in flight?
3. How do you keep several open tabs consistent?
4. How would web push change the unread count?
5. What do you show if the stream is blocked by a proxy?
6. How would you test the burst with a fake clock?
