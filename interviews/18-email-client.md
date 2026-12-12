# Interview 18 · Design an email client

> 45-minute frontend system design mock. Level: L5. Chapters: 11, 12, 14, 33, 45, 46.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Mailbox size, offline, threading, compose, search, multiple accounts |
| Estimate | 5 | Messages per mailbox, list payload, sync traffic, draft saves |
| API and client model | 5 | Folder list, message list, thread, delta sync, send and drafts |
| Component tree | 10 | Shell, folder tree, message list, reading pane, composer, sync engine |
| Deep dives | 15 | List rendering, keyboard triage, cache and invalidation, offline outbox, compose forms |
| Wrap | 5 | Failure modes, security of message HTML, metrics |

## Clarifying questions

1. How large are mailboxes? → Typical inboxes hold 20,000 messages; heavy users have 500,000 across folders.
2. Must it work offline? → Reading recent mail and composing must work offline; sends queue until online.
3. Is mail threaded? → Yes, conversations group by thread, newest first.
4. How do people triage? → Mostly by keyboard: next, previous, archive, delete, mark read, label.
5. How does new mail arrive? → Within seconds while the app is open, through a push channel.
6. Is search server-side? → Full-text search is on the server; recent mail is also searchable offline by subject and sender.
7. Can the same mailbox be open in several tabs or devices? → Yes, and reading on the phone must mark mail read on the desktop.
8. What does compose include? → Rich text, attachments up to 25 MB, recipients with autocomplete, drafts saved automatically.
9. Is message HTML trusted? → No: it comes from anyone on the internet.

## Client-cost estimate

- **List:** a list row is about 300 bytes (sender, subject, snippet, flags); a 50-row page is 15 KB, the whole 20,000-message inbox 6 MB, so the list loads by page and renders virtually.
- **Rendering:** 20,000 rows as DOM is unworkable; a virtualized list mounts a few dozen.
- **Sync:** a delta sync since the last history id is usually a few hundred bytes; a full resync only after a long absence.
- **Drafts:** saving on every keystroke would be dozens of writes a minute; debouncing to every few seconds and on blur is enough.
- **Offline store:** the last 30 days of messages without attachments is about 50 MB in IndexedDB for a heavy user.

## API and client model

- `GET /v1/folders` returns folders and labels with unread counts.
- `GET /v1/messages?folder=…&cursor=…` returns a page of message summaries with a cursor.
- `GET /v1/threads/:id` returns the messages in a conversation, with sanitized-on-render HTML bodies.
- `GET /v1/sync?since=…` returns changes (new, deleted, flag and label changes) since a history id.
- `POST /v1/messages/send` and `PUT /v1/drafts/:id` take an idempotency key so retries never send twice.
- Client state: a normalized cache of messages and threads keyed by id, list queries keyed by folder and cursor, the history id, an outbox of pending mutations (send, archive, mark read) and draft state per composer.

## Component tree

```text
MailShell
  FolderTree (unread counts from the cache)
  MessageList (virtualized, cursor pages, roving focus, selection)
  ReadingPane (thread view, sandboxed message bodies)
  Composer (rich text, recipients, attachments, autosave)
  SyncEngine (push channel, delta sync, outbox, conflict handling)
  QueryCache (normalized messages, tag invalidation)
```

## Deep dives

- [11 virtualized list](../chapters/part-03/11-virtualized-list/): 50000 rows mount 23 nodes when virtualized, so the message list renders only the visible window with a small overscan, and row height is fixed so scrolling stays predictable.
- [12 infinite scroll](../chapters/part-03/12-infinite-scroll/): rapid sentinel fires still make one in-flight load and 3 fetches for 3 pages, so older mail loads by cursor with one request at a time and no duplicate pages when new mail shifts offsets.
- [46 query cache and invalidation](../chapters/part-13/46-query-cache-and-invalidation/): without invalidation 8 of 12 screens show stale data, tag invalidation makes 0 stale with 58 refetches, and 8 simultaneous mounts dedupe to 1 request, so archiving a message updates the folder list, unread counts and thread view through tags rather than refetching everything.
- [33 offline sync conflicts](../chapters/part-08/33-offline-sync-conflicts/): the outbox applies 9 offline mutations with 1 conflict surfaced by version and skips duplicates, so archive, mark-read and send are queued with idempotency keys and replayed once on reconnect, and a message deleted elsewhere is reported rather than resurrected.
- [45 forms and validation](../chapters/part-13/45-forms-and-validation/): a 200-field form re-renders 200 times per keystroke with form-level state and 1 with field subscriptions, and last-wins async validation shows a stale result in 5280 of 10000 runs, so the composer subscribes per field and guards recipient lookups against out-of-order responses.
- [14 selection and focus](../chapters/part-03/14-selection-and-focus/): the list keeps exactly 1 tabbable item with aria-activedescendant, so keyboard triage moves an active row without moving browser focus through 50 rows.

## Accessibility and security

Message HTML is hostile: render it sanitized inside a sandboxed iframe with no scripts, block remote images by default to stop tracking pixels, and rewrite links to show their real destination. The list is a keyboard-first listbox or grid with announced counts and actions; shortcuts are discoverable and can be turned off. Attachments are scanned on the server and downloaded with a content disposition that prevents inline execution.

## Wrap

Page and virtualize the list, keep a normalized cache invalidated by tags, sync by deltas over a push channel, queue every mutation in an idempotent outbox for offline use, and treat message bodies as untrusted. Watch time to inbox, time from push to visible message, outbox backlog, draft save failures, and sanitizer rejections.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Virtualizes and pages the message list with cursors and keeps keyboard triage on one active row.
- **Senior:** Renders message HTML sanitized in a sandboxed frame with remote images blocked by default.
- **Senior:** Saves drafts with debouncing and sends with an idempotency key.
- **Staff:** Designs delta sync with a history id and a full-resync fallback, and keeps counts consistent across tabs and devices.
- **Staff:** Defines the offline store's scope and eviction, and what happens to queued actions that conflict.
- **Staff:** Plans cache invalidation by tags so one archive updates list, counts and thread without refetching everything.
- **Principal:** Decides how much search runs on the client versus the server, weighing privacy, storage and latency.
- **Principal:** Sets the protocol boundary (JMAP-style API, IMAP bridge or proprietary) as a multi-year decision.
- **Principal:** Owns the security model for hostile content across web, desktop and mobile clients.

## Red flags

- Rendering the whole mailbox into the DOM
- Injecting message HTML into the app's own document
- Loading remote images by default
- Send without an idempotency key, so retries send twice
- Refetching every list after each action instead of invalidating precisely
- Offline actions that silently overwrite changes made on another device

## Follow-ups

1. New mail arrives while the user is scrolled halfway down the list. What happens?
2. How do you keep unread counts right across three open tabs?
3. How would you implement undo send?
4. What is cached offline, and how is it evicted?
5. How do you search mail that is only partly on the device?
6. An attachment upload fails at 90%. What does the user see?
