# Interview 08 · Design a chat client

> 45-minute frontend system design mock. Chapters: 08, 09, 10, 12, 14, 21, 28, 33 (optional).

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Rooms, receipts, media, offline, presence |
| Estimate | 5 | History size, message rate, reconnect cost |
| API and client model | 5 | History cursor, send, stream, presence |
| Component tree | 10 | Virtualized messages, composer, connection banner |
| Deep dives | 15 | Ordering and gap fill, history scroll, optimistic send, composer accessibility, offline outbox |
| Wrap | 5 | Failure UI, metrics |

## Clarifying questions

1. Which conversations exist? → One-to-one chats and groups of up to 200 people.
2. Are there read receipts? → Delivered and read states per message, aggregated for groups.
3. Can users paste images? → Yes, uploaded in the background with a placeholder bubble.
4. Does it work offline? → Users can compose offline and sends sync later.
5. How is presence shown? → An online dot and a typing indicator, with a short TTL.
6. How long is history? → Years, loaded by cursor in both directions.
7. How fast is a busy room? → Up to about 5 messages per second in a large group.
8. What about encryption? → End-to-end is out of scope here, but the client must not log message bodies.
9. Which clients? → Desktop and mobile web, one session per tab.

## Client-cost estimate

- **History:** thousands of messages per room, so the list is virtualized and loaded bidirectionally by cursor.
- **Stream:** about 5 messages per second is cheap to apply if each is an id-keyed entity update, and expensive if each re-renders the whole list.
- **Reconnects:** a mobile client drops often, and an instant reconnect on every drop would hammer the gateway, so backoff with jitter is required.
- **Memory:** cap loaded pages per room and evict the far end.

## API and client model

- `GET /rooms/:id/messages?before=` returns a page of messages older than a cursor, and `after=` returns newer ones.
- `POST /rooms/:id/messages` sends `{ clientId, text }`, with the client id acting as an idempotency key.
- The WebSocket stream carries `message`, `receipt` and `presence` events with monotonically increasing ids.
- Client state: messages as entities by id, per-room id lists, a pending map keyed by `clientId`, the last applied event id and the outbox.

## Component tree

```text
ChatRoute
  ConnectionBanner (connecting, offline, stale)
  MessageVirtualList (bidirectional window, jump to latest)
    MessageBubble (status: sending, sent, failed)
  Composer (textarea, send, attachment)
  PresenceBar
StreamClient (backoff + jitter, Last-Event-ID) -> EntityStore -> OptimisticQueue
```

## Deep dives

- [28 realtime transport](../chapters/part-06/28-realtime-transport/): 20 drops cost 20 opens without backoff against 4 with it, and a replay delivered the 2 missed events, so ordering and gap fill come from event ids.
- [12 infinite scroll](../chapters/part-03/12-infinite-scroll/): rapid triggers produce 3 fetches and 6 items with no duplicate pages, so loading older history is locked and keyed, with a jump-to-latest control for the other direction.
- [10 optimistic UI](../chapters/part-02/10-optimistic-ui/): an optimistic send paints at 0 ms against 200 ms pessimistically, so the bubble appears instantly with a sending state and flips to sent or failed.
- [14 selection and focus](../chapters/part-03/14-selection-and-focus/): one tabIndex of 0 and an active index of 0 give a single tab stop, so the composer and message list are navigable without trapping focus.
- [33 offline sync and conflicts](../chapters/part-08/33-offline-sync-conflicts/): 9 of 10 queued writes apply and 1 conflicts on replay, and a second replay applies none, so sends made offline survive reload and are never duplicated.
- [09 normalized cache](../chapters/part-02/09-normalized-cache/): 1 updateEntity updates every view that shows an entity, so a receipt change updates the bubble and the room preview together.

## Accessibility and security

Announce new messages through a polite live region without interrupting typing, expose each message's sender and time, keep focus in the composer after sending, and make the status of a failed message reachable by keyboard. Messages are untrusted text: render them as text, sanitise link previews, and show external URLs with their real host. Authenticate the socket, refresh the token before it expires, and avoid putting message bodies in logs or analytics.

## Wrap

Show a connection banner rather than silent failure, mark messages as failed with a retry action, and keep the outbox in persistent storage. Track send latency, delivery success, reconnect rate, gap-fill volume and message render time in large rooms.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Sends messages optimistically with a client id, reconciles server acks and keeps order with server sequence numbers.
- **Senior:** Virtualizes long histories, keeps the scroll anchored when older messages load and announces new ones politely.
- **Senior:** Reconnects with backoff and resumes from the last sequence without duplicates.
- **Staff:** Defines the message and presence protocol so web and native clients share it.
- **Staff:** Plans the offline outbox and conflict rules for edits and deletes.
- **Staff:** Measures send-to-deliver latency and reconnect storms, and plans capacity for them.
- **Principal:** Weighs WebSocket, server-sent events and a hosted realtime service by cost and lock-in.
- **Principal:** Decides on end-to-end encryption and what it removes, such as server search.
- **Principal:** Sets retention and moderation policy together with legal, since it shapes the data model.

## Red flags

- Using timestamps as the only ordering key
- Reconnecting immediately on every drop
- No pending or failed state for sent messages
- Mounting the whole history in the DOM
- Retrying sends without a client id, so messages duplicate

## Follow-ups

1. How do you order messages when two clients send at the same moment?
2. What happens to the scroll position when older history prepends?
3. How would you show read receipts in a group of 200?
4. How do you keep several tabs from each holding a socket?
5. What do you do when the server cannot replay from your last event id?
6. How would you test the reconnect storm?
