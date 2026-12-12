# Interview 11 · Design collaborative comments

> 45-minute frontend system design mock. Chapters: 08, 09, 10, 15, 22, 23, 28.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Threads, editors, rich text, auth, presence |
| Estimate | 5 | Event rate, reconnects, conflict surface |
| API and client model | 5 | Thread CRUD, stream events, auth |
| Component tree | 10 | Comments pane, thread, composer, presence |
| Deep dives | 15 | Presence and ordering, optimistic add, local undo, sessions, rich text safety, races |
| Wrap | 5 | Sync story, failure UI |

## Clarifying questions

1. Where do comments live? → In a sidebar next to a document, anchored to ranges of text.
2. How many people at once? → Up to 20 simultaneous editors and commenters per document.
3. Is rich text allowed? → Bold, links and mentions, but no arbitrary HTML.
4. How is it authenticated? → A cookie session, with permissions checked per document.
5. What must be live? → New comments, edits, resolves and presence.
6. What about conflicts? → Two edits to the same comment are rare, but must not silently overwrite each other.
7. Is there undo? → Local undo for the user's own composer text only.
8. What if the user is offline? → Drafts are kept locally and sent when connectivity returns.
9. Are comments searchable? → By text and author, on the server.

## Client-cost estimate

- **Events:** 20 people produce a few comment events per second at peak, which is cheap to apply as entity updates.
- **Reconnects:** laptops sleep and networks flap, so reconnects with replay happen constantly and must be routine.
- **DOM:** a document may have hundreds of threads, so collapse resolved ones and window the list.
- **Conflicts:** edits to the same comment need a version check, because last-write-wins would silently lose someone's text.

## API and client model

- `GET /docs/:id/threads` returns threads with comments, anchors and resolve state.
- `POST /docs/:id/threads/:tid/comments` adds a comment with a client id used for idempotency.
- `PATCH /comments/:id` edits a comment with `{ text, baseVersion }` and returns a conflict if the version moved.
- The stream carries `comment.created`, `comment.updated`, `comment.resolved` and `presence` events with ids for replay.
- Client state: threads and comments as entities by id, a pending map for optimistic adds, the last applied event id and presence by user.

## Component tree

```text
CommentsPane
  ThreadList (resolved threads collapsed)
    Thread
      Comment (author, text rendered as text)
      Composer (local undo, mentions, draft persistence)
  PresenceAvatars
StreamClient (backoff + jitter, Last-Event-ID) -> EntityStore -> OptimisticQueue
```

## Deep dives

- [28 realtime transport](../chapters/part-06/28-realtime-transport/): 20 drops cost 20 opens without backoff against 4 with it, and a replay delivered the 2 missed events, so presence and comment events use ids and a gap fill after every reconnect.
- [10 optimistic UI](../chapters/part-02/10-optimistic-ui/): an optimistic comment paints at 0 ms and a pessimistic one at 200 ms, so a new comment appears immediately and rolls back to the exact snapshot if the server rejects it.
- [15 undo and redo](../chapters/part-03/15-undo-redo/): coalesced typing gives an undo depth of 1 and 100 edits undo and redo to the same state, so undo covers only the user's own composer text, not other people's comments.
- [22 XSS and safe HTML](../chapters/part-05/22-xss-safe-html/): the innerHTML path ran 1 sink execution against 0 for textContent, so rich text is stored as a restricted structure and rendered through text nodes.
- [08 abort, races and stale results](../chapters/part-02/08-abort-races-and-stale/): 1 request is aborted and 0 remain in flight, so a slow edit response cannot overwrite a newer one.
- [23 tokens and storage](../chapters/part-05/23-tokens-and-storage/): an XSS payload reads a localStorage token but not an HttpOnly cookie, so the session is a cookie and the stream refreshes auth before it expires.
- [09 normalized cache](../chapters/part-02/09-normalized-cache/): 1 updateEntity changes every view of an entity, so a resolved thread updates the pane, the margin marker and the count together.

## Accessibility and security

Announce new comments politely and announce resolves, keep keyboard focus in the composer while others type, and make mentions and anchors reachable by keyboard. Render comment text as text and never accept HTML from the client; validate mentions server-side. Check document permissions on every event, scope the stream by document, and refresh credentials mid-connection.

## Wrap

Be honest about the sync story: comments are append-mostly and ordered by server id, edits use version checks, and anything resembling concurrent text editing of the document itself needs OT or a CRDT, which is out of scope here. Show pending and failed states, keep drafts locally and track comment latency, reconnect rate, conflict rate and rollback rate.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Applies comments optimistically, threads them by parent id and keeps them anchored as the document changes.
- **Senior:** Sanitises user content, escapes mentions and keeps the thread keyboard-navigable.
- **Senior:** Syncs over one realtime channel with a cursor and resolves concurrent edits to the same comment.
- **Staff:** Designs anchoring as a shared service that documents, code review and design tools can all use.
- **Staff:** Defines the permission model for comments and mentions with the access-control owners.
- **Staff:** Plans migration of existing comments when the document model changes.
- **Principal:** Decides whether comments need operational transforms or CRDTs, or whether last-writer-wins is enough.
- **Principal:** Weighs building collaboration in-house against a vendor by cost and data ownership.
- **Principal:** Sets notification and moderation policy for mentions across products.

## Red flags

- Claiming OT or CRDT behaviour with no sync story
- Storing or rendering comment HTML as sent by the client
- A socket with no plan for token expiry or reconnect
- Last-write-wins on comment edits with no version check
- A local undo stack that can undo other people's actions

## Follow-ups

1. What happens when two people edit the same comment at once?
2. How do you anchor a comment when the text it points to changes?
3. How do you show who is typing without flooding the stream?
4. What do you do when permissions are revoked mid-session?
5. How would you support mentions that trigger notifications?
6. How would you test presence and reconnects with a fake clock?
