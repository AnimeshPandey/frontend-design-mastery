# 168 · Database Upgrades With Tabs Open

> Level: L5 · Part 2 · Builds on: 33, 104

## The problem

Meera releases a new version of her notes app. It needs one more IndexedDB object store, so the code asks for database version 2. For some readers the app now shows a spinner forever. They have the site open in another tab, loaded before the release, and that tab still holds a version 1 connection.

No error is thrown. The new tab gets a `blocked` event that nobody listens for, and every later open of the same database waits behind it.

## How it works

![Diagram: old tab, then version 2, then new tab](diagram.svg)

A version change needs the database to itself. When `open` asks for a higher version, the browser fires `versionchange` at each open connection. If any of them does not call `close`, the request gets `blocked` and waits.

Opens of one database are handled one at a time, in order. While the upgrade waits, a third tab gets nothing at all, even if it asks for the old version. When the upgrade has run, that old request fails with `VersionError`, because the database is now newer than the code.

The fix has two halves. Every tab listens for `versionchange`, closes its connection and asks the reader to reload. The tab doing the upgrade listens for `blocked` and asks the reader to close other tabs of this site. Later tabs get no event, so also show a message when opening takes too long.

`close` returns at once, but the connection stays open until its transactions finish. New transactions throw `InvalidStateError` from that moment. If the tab closes inside `versionchange`, Chromium and Firefox send no `blocked` event while the transaction runs, so a slow transaction looks like a hang. If it called `close` before the new open, Chromium does send one. The specification text reads as if the event should fire in both cases. The lab in this folder records what the engines do.

Object stores can be created and deleted only during `upgradeneeded`. A visitor can arrive from any earlier version, including none, so `upgradeThrough` runs each step after theirs, in order. An upgrade that throws is rolled back, and the database keeps its old version.

## The code

- [`createDatabase`](database-upgrades-with-tabs-open.ts): the model of one database and its open queue
- [`upgradeThrough`](database-upgrades-with-tabs-open.ts): one step for each version
- [`openCarefully`](database-upgrades-with-tabs-open.ts): close when asked, and report being blocked or outdated

## Run it

```bash
npx tsx chapters/part-02/168-database-upgrades-with-tabs-open/demo.ts
npx vitest run 168-database
npm run labs -- 168-database
```

<!-- demo-output:start -->
```text
MODEL: several tabs share one database
[1/3] An old tab never listens for versionchange, and the new release asks for version 2
when                new tab, v2       third tab, old code, v1
------------------  ----------------  -----------------------
old tab still open  blocked           nothing                
old tab closed      blocked, success  VersionError           
[2/3] The old tab opened carefully, so it closes itself when asked
old tab: asks for a reload
new tab: ready
old tab then saves a draft: InvalidStateError
[3/3] Version 3 ships. Which upgrade code gives every visitor the same database?
upgrade code             first visit          had version 2         
-----------------------  -------------------  ----------------------
only the newest step     files                drafts outbox files   
create everything        drafts outbox files  AbortError, stays at 2
every step since theirs  drafts outbox files  drafts outbox files   

RESULT: the old tab left the new one with "blocked" and the third with "nothing".
        a tab that closes on versionchange let the upgrade through, and its next save threw InvalidStateError.
        only running every step since the visitor's version gave both visitors "drafts outbox files".
```
<!-- demo-output:end -->

## Trade-offs

Closing on `versionchange` leaves the old tab without storage. Save what is on screen first, or keep it in memory and say that a reload is needed. Reloading by yourself is tidy and can throw away what the reader was typing.

A change that only adds a store or an index is easy on new code and hard on old code: the old tab cannot open the new version at all. If you roll a release back, everyone who already upgraded gets `VersionError`. Ship the rollback as old behaviour with the new version number. Calling `open` with no version connects to whatever version exists. On a new browser it creates an empty version 1, so a tool that must only read should abort in `upgradeneeded`.

A separate database for each feature shrinks what one upgrade can block, and you give up transactions across them.

**Model limits:** events run at once rather than as queued tasks, there is one database, and transactions only count as running or finished. The model has no indexes, records, storage quota or `deleteDatabase`, and no open without a version. It lets `createStore` run at any time, and it never sends `blocked` for a closing tab.

## How it's done in production

- W3C, [Indexed Database API](https://www.w3.org/TR/IndexedDB/): the connection queue and the upgrade steps
- MDN, [Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB): version changes while the app is open in another tab
- MDN, [`versionchange`](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event) and [`blocked`](https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event)
- MDN, [`IDBDatabase.close()`](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/close): pending transactions finish first
- MDN, [`IDBFactory.open()`](https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open): opening without a version

## Interview angle

1. A release adds an IndexedDB store and some users see an endless spinner. Why? *Hint:* Another tab holds the old version. *Follow-up:* How would you have found this before release?
2. What do `versionchange` and `blocked` each tell you? *Hint:* One goes to the holder, one to the asker. *Follow-up:* What should each one show the reader?
3. A tab calls `close` during a write. What happens? *Hint:* The write finishes and new transactions throw. *Follow-up:* What does the waiting tab see?
4. How do you write upgrades for users on every old version? *Hint:* Start from `oldVersion` and run each step. *Follow-up:* Can you ever delete a step?
5. You must roll back a release that upgraded the database. What breaks? *Hint:* The old code asks for a lower version. *Follow-up:* What do you ship instead?
6. An upgrade must rewrite many records. Where does the time go? *Hint:* Everything waits for the upgrade transaction. *Follow-up:* What would you move out of the upgrade?
7. Where else does old code meet new data? *Hint:* A service worker, a cache, another tab's messages. *Follow-up:* How do you version a message between tabs?
8. How do you test this? *Hint:* Two pages on one origin in one browser context. *Follow-up:* Which events would you assert did not fire?

## Red flags

- Opening a database with no `versionchange` handler
- No handling for `blocked`, so a wait looks like loading
- An upgrade that creates every store without looking at `oldVersion`
- Rolling back a release without checking the database version
- Reloading a tab that has unsaved input

## Challenges

1. **`stepsToRun`**: given the old version, the new version and the steps you have, return the steps to run in order, throw `RangeError` for a downgrade and throw an error naming a missing step.
2. **`openOutcome`**: given the requested version, the current version and the open connections, return `"VersionError"`, `"open"`, `"upgrade"`, `"waiting"` or `"blocked"`.

```bash
npx vitest run --config vitest.challenges.config.ts 168-database
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-02/168-database-upgrades-with-tabs-open).

## Go further

- [Chapter 33](../../part-08/33-offline-sync-conflicts/) (offline sync): what to do with the records once the store is there
- [Chapter 104](../../part-21/104-desktop-shells-and-long-lived-clients/) (long lived clients): old code that stays running for days
- [Chapter 32](../../part-08/32-service-worker-cache/) (service worker cache): the same old and new problem for cached files
