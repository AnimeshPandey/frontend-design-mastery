# Interview 15 · Design a collaborative document editor

> 45-minute frontend system design mock. Level: L5. Chapters: 15, 28, 33, 57, 58.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Document size, concurrent editors, offline, rich content, comments, history |
| Estimate | 5 | Operations per second, document size, metadata overhead, reconnect replay |
| API and client model | 5 | Snapshot endpoint, operation stream, presence, document model |
| Component tree | 10 | Document model, sync engine, view, selection, presence, undo |
| Deep dives | 15 | OT or CRDT, schema and position mapping, transport, offline, undo |
| Wrap | 5 | Failure modes, document growth, metrics |

## Clarifying questions

1. How large are documents? → Typically 5 to 20 pages; the largest are about 300 pages of text with headings, lists and images.
2. How many people edit at once? → Usually 1 to 5; a shared meeting-notes document can have 50 people typing during a meeting.
3. Must it work offline? → Yes: edits made on a train must merge when the laptop reconnects, possibly hours later.
4. What content is supported? → Paragraphs, headings, lists, bold, italic, code, links, images and inline comments.
5. Do we have a server that orders edits? → Yes, every document has a server; peer-to-peer is not required.
6. Is there version history? → Named versions and a per-user history panel; restoring a version must not lose others' later edits.
7. How fast should remote edits appear? → Within 200 ms for people on the same continent.
8. How do comments attach? → To a range of text, and they must stay on that text as others edit around it.
9. Is paste from other apps common? → Yes, especially from web pages and other word processors.

## Client-cost estimate

- **Operations:** 50 people typing about 3 characters a second is 150 operations a second to apply and render; batching per animation frame keeps rendering at one update per frame.
- **Document size:** 300 pages at about 3,000 characters a page is 900,000 characters; with a CRDT's per-character id and parent, metadata can be several times the text unless runs from one author are stored together.
- **Tombstones:** deletes leave tombstones until every replica has seen them, so a heavily edited document can carry as many deleted as live characters.
- **Reconnect:** an offline laptop may return with thousands of operations; replay must be idempotent and batched, not one request per keystroke.
- **Presence:** 50 cursors updating 10 times a second is 500 small messages a second, so presence is throttled and kept off the document channel.

## API and client model

- `GET /v1/docs/:id/snapshot` returns the latest compacted document state and the version it includes.
- `GET /v1/docs/:id/ops?after=…` returns operations after a version, used on reconnect before the live stream resumes.
- `POST /v1/docs/:id/ops` takes a batch of client operations with client id and sequence numbers; the server acknowledges by sequence.
- A WebSocket per open document carries remote operations and, on a separate logical channel, presence (cursor and selection per user).
- Client state: the document model (blocks of marked runs on top of a sequence), the pending outbox of unacknowledged operations, the per-user undo stack, and comment anchors as positions mapped through every step.

## Component tree

```text
EditorRoute
  DocumentStore (snapshot + operations → schema-valid document)
    SyncEngine (outbox, acknowledgements, reconnect replay, version)
    Transport (one socket, backoff, ordered replay)
  EditorView (contenteditable or custom view, beforeinput → steps)
    SelectionMapper (maps local selection and comment anchors through remote steps)
    PresenceLayer (remote cursors, throttled)
  UndoManager (per user, inverts own steps only)
  CommentsPanel (anchors mapped through steps)
```

## Deep dives

- [57 CRDT and OT basics](../chapters/part-15/57-crdt-and-ot-basics/): index operations applied as they arrive leave replicas agreeing in 0 of 1000 delivery orders, and a sequence CRDT agrees and keeps every edit in 1000 of 1000, so edits are never sent as raw positions; with a central server either OT or a CRDT works, and offline-first editing tips the choice towards a CRDT.
- [58 rich-text document model](../chapters/part-15/58-rich-text-document-model/): a model that never normalizes breaks a schema invariant in 1000 of 1000 states, and a selection kept as raw offsets stays on its word in 15 of 1000 seeds against 1000 when mapped through each step, so the document has one canonical shape and every comment anchor and remote cursor is mapped through every step.
- [28 realtime transport](../chapters/part-06/28-realtime-transport/): reconnecting with backoff opens 4 sockets where a naive client opens 20, and replay from the last event id fills gaps after drops, so the editor keeps one socket per document and asks for operations after its last acknowledged version on reconnect.
- [33 offline sync conflicts](../chapters/part-08/33-offline-sync-conflicts/): the outbox applies 9 offline mutations once and skips duplicates on replay, so operations made offline carry client ids and sequence numbers and the server ignores ones it has already applied.
- [15 undo and redo](../chapters/part-03/15-undo-redo/): coalescing typing turns "hello" into an undo depth of 1, so undo groups a burst of typing into one step and reverts only the current user's own steps, expressed as new operations rather than a rewind of shared history.

## Accessibility and security

The editing surface must work with screen readers and keyboard only: native text input, announced formatting changes, and remote edits that do not steal focus or move the reading position. Remote cursors are decorative to assistive technology, with an optional summary of who is present. Paste must be sanitized before it is coerced to the schema, links checked for safe schemes, and the server must enforce document permissions on every operation, not just when the document opens.

## Wrap

Model the document as a schema-valid tree over a sequence that converges, send operations rather than positions, map selections and comments through every step, keep an idempotent outbox for offline work, and undo per user. Watch time from keystroke to remote render, operation backlog per client, reconnect replay size, document metadata growth, and the rate of schema normalization fixes.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Sends operations with ids or transforms instead of raw positions, and explains why positions diverge under concurrency.
- **Senior:** Maps the local selection, remote cursors and comment anchors through every step.
- **Senior:** Keeps an outbox with sequence numbers so reconnect replay is idempotent.
- **Staff:** Chooses OT or a CRDT from the offline and server requirements, and plans tombstone collection and snapshotting so documents do not grow without bound.
- **Staff:** Defines the schema and normalization so paste, collaboration and undo all produce one canonical document shape.
- **Staff:** Separates presence from document operations and throttles it, so 50 cursors cannot starve edits.
- **Principal:** Decides whether to build the sync engine or adopt an existing CRDT library, by data ownership, migration cost and the team that would maintain it.
- **Principal:** Sets the document format as a long-term contract, with versioned schemas and a migration path for documents written years ago.
- **Principal:** Plans the move from server-ordered editing to offline-first or end-to-end encrypted documents, and what each would cost.

## Red flags

- Sending "insert at position N" and applying it unchanged on every client
- Saving the editor's HTML as the document
- Comment anchors stored as character offsets
- Undo that rewinds everyone's edits
- No plan for tombstones or document growth
- Presence messages on the same unthrottled channel as edits

## Follow-ups

1. Two people type at the same spot at the same time. What should the result look like?
2. How do you restore a named version without losing edits made after it?
3. How would you add tables to the schema without breaking existing documents?
4. A laptop comes back online after two days with 5,000 operations. What happens?
5. How do you keep a 300-page document fast to open?
6. What changes if documents must be end-to-end encrypted?
