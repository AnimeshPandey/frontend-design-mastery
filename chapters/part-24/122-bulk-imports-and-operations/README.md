# 122 · Bulk Imports and Operations

> Level: L5 · Part 24 · Builds on: 10, 45, 53, 110

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/122-bulk-imports-and-operations/).
<!-- casebook:end -->

## The problem

A CRM's support queue has a recurring ticket: "I imported my contacts and now everyone is there twice." The importer sent rows one at a time from the browser. A sales operations manager started a 50,000-row file, watched the progress bar for two minutes, closed the laptop to catch a train, and ran the file again that evening because the product showed no record of where it had stopped. Another ticket in the same week: "I reassigned all 12,000 open leads and only 50 moved." The select-all checkbox had selected the rows on the current page.

Most enterprise products have a CSV importer, a select-all, and a bulk action menu, and they go wrong at the same places: what happens to a retried request, what "all" means, and how a bad run is undone. These are frontend decisions as much as backend ones, because the browser decides where a file is checked, what a selection sends, and what the person sees while it runs.

## How it works

![Diagram: file preview, then idempotent batches, then undo log](diagram.svg)

**Getting the file in.** `imports` runs 100 imports of 50,000 rows. 2% of rows are bad (a malformed email, a missing required field), 0.1% of requests fail after the server has saved the row, and 10% of people close the tab partway and run the whole file again.

- **One request, all or nothing**: no duplicates and nothing half written, but the person waits 50 seconds (20 to upload, 30 to check) to learn that 1,000 rows are bad, fixes them, and starts over. A slower file runs into proxy timeouts: by default nginx and AWS Application Load Balancers close a connection after 60 seconds with no data.
- **Row by row from the browser, six at a time, retrying failures**: the first error shows in a third of a second, but there are 2,492 duplicate rows per import. A few come from retries of requests the server had already saved; almost all come from people running the file again after closing the tab, because the browser was the only thing that knew how far it got. 48,998 rows are written before anyone can fix the bad ones.
- **Batches of 500 with an idempotency key per batch**: the key is the file's hash plus the batch number, so a retry or a second run of the same file returns the saved result and writes nothing twice. No duplicates; errors arrive with each batch, all of them after 150 seconds.
- **Check the file in a worker first, then a server job in keyed batches**: a Web Worker streams the file (`Blob.stream()`), parses it and checks every row in 3 seconds, before anything is written. The person fixes errors in a preview, then the server runs the import as a job that survives a closed tab (chapter 110) and reports progress.

The IETF's Idempotency-Key header draft (version 09, November 2026) writes down what the server does with a key: a retry sent while the original request is still being processed should get `409 Conflict`, and a request reusing a key with a different payload should get `422 Unprocessable Content`. Stripe's v1 API keeps keys for at least 24 hours. Shopify's bulk mutations take the job approach for large imports: the app uploads a JSONL file of up to 100 MB to a staged upload URL, starts `bulkOperationRunMutation`, and later downloads a JSONL file of results with an error per failed line.

The preview is where the frontend earns its keep: map each column to a field, with sample values beside each choice so a wrong mapping is visible, an option not to import a column (HubSpot's importer has one), a count of valid rows and a list of errors by line number, and a downloadable file of the rejected rows.

**What select all sends.** `bulkEdit` follows 100 bulk reassignments. Someone filters to 12,000 rows, selects all and reassigns them. Others edit each row about once a day, so rows leave the filter and new ones join while the 10 minute job runs.

- **The ids on the current page**: 11,909 rows the person meant are not changed. The fix in the interface is a banner like Gmail's: "All 50 on this page are selected. Select all 12,000 that match."
- **Every id, fetched page by page in the browser and then sent**: nothing is missed, but the person waits 72 seconds for 240 page requests, and 50.8 rows that someone else had moved out of the filter are changed anyway.
- **The filter, re-run by the server for each batch**: no stale rows, but 41.6 rows that joined the filter after the person looked are changed, and the count they confirmed is not the count that changed.
- **The filter, with the matching ids fixed at confirmation and each row checked again when its batch runs**: none of either. Rows that no longer match are skipped and reported: "11,959 reassigned; 41 no longer matched and were left as they were."

**Undoing a bad import.** `undo` follows 100 imports found to be wrong 0 to 7 days later, from a column mapped to the wrong field. 60% of their rows were new records and 40% updated existing ones, and other people kept editing.

- **Support restores last night's backup**: 13.8 hours of waiting, and 15,641 edits per wrong import are lost, about half of them to records the import never touched.
- **Delete the rows the import created**: instant, but the 19,985 records it updated stay wrong with no one told, and 4,663 edits to the created rows are deleted with them.
- **Restore every row's old values from the import's change log**: nothing left wrong, but 7,755 later edits are overwritten.
- **The same, skipping rows edited since the import and listing them**: no edits lost; 7,755 rows go to a person to check, side by side with what the import wrote and what changed after.

## The code

- [`files`, `IMPORT`, `importFile`, `imports`](bulk-imports-and-operations.ts): how a file gets in
- [`selections`, `SELECT`, `bulkEdit`](bulk-imports-and-operations.ts): what select all sends
- [`wrongImports`, `UNDO`, `undo`](bulk-imports-and-operations.ts): how a wrong import is undone

## Run it

```bash
npx tsx chapters/part-24/122-bulk-imports-and-operations/demo.ts
npx vitest run 122-bulk-imports-and-operations
```

<!-- demo-output:start -->
```text
MODEL: the CSV importer and bulk actions of a CRM whose customers move tens of thousands of records at a time
[1/3] 100 imports of 50,000 rows; 2% of rows are bad; 0.1% of requests fail after the server saved them; 10% of people close the tab partway and run the file again
how the file gets in                                                        duplicate rows per import  rows written before the errors could be fixed  seconds until the first error shows  seconds until every error shows
--------------------------------------------------------------------------  -------------------------  ---------------------------------------------  -----------------------------------  -------------------------------
one request, all or nothing (20 s upload, 30 s to check)                    0                          0                                              50.00                                50
row by row from the browser, 6 at a time, retrying failures                 2492                       48998                                          0.32                                 250
batches of 500, 1.5 s each, with an idempotency key per batch               0                          48998                                          1.50                                 150
check the file in a worker first (3 s), then a server job in keyed batches  0                          0                                              0.00                                 3
[2/3] 100 times someone filters to 12,000 rows, selects all and reassigns them; others edit each row about once a day; the job takes 10 minutes
what select all sends                                                         rows the user meant but not changed  rows changed that no longer matched  rows changed that the user never saw  seconds before the job starts
----------------------------------------------------------------------------  -----------------------------------  -----------------------------------  ------------------------------------  -----------------------------
send the ids on the current page (50)                                         11909                                0.0                                  0.0                                   0
fetch every id in the browser (240 pages), then send them                     0                                    50.8                                 0.0                                   72
send the filter; each batch re-runs it                                        0                                    0.0                                  41.6                                  0
send the filter; the server fixes the ids at confirmation and re-checks each  0                                    0.0                                  0.0                                   0
[3/3] 100 imports found to be wrong 0-7 days later; 60% of their rows were new and 40% updated existing records; others kept editing
how a wrong import is undone                                 rows left wrong with no one told  rows listed for a person to check  other people's edits lost  hours until fixed
-----------------------------------------------------------  --------------------------------  ---------------------------------  -------------------------  -----------------
support restores last night's backup                         0                                 0                                  15641                      13.8
delete the rows the import created                           19985                             0                                  4663                       0.0
restore every row's old values from the import's change log  0                                 0                                  7755                       0.0
the same, but skip rows edited since and list them           0                                 7755                               0                          0.0

RESULT: row-by-row imports from the browser created 2492 duplicate rows per import, almost all from people running the file again after closing the tab; keyed batches created none; checking the whole file in a worker showed every error in 3 s before anything was written, against 150 s and 48998 rows already written for batches
        select all that sent the current page missed 11909 of 12,000 rows; fetching every id first made the user wait 72 s and changed 50.8 rows that no longer matched; re-running the filter per batch changed 41.6 rows the user never saw; fixing the ids at confirmation and re-checking each changed none of either
        restoring a backup took 13.8 hours and lost 15641 edits per wrong import; deleting created rows left 19985 updated rows wrong with no one told; restoring old values from a change log lost 7755 later edits, and skipping edited rows listed 7755 for review and lost none
```
<!-- demo-output:end -->

## Trade-offs

Checking a file in the browser duplicates rules the server also enforces, so share one schema between them or the preview will pass rows the server rejects. A worker that parses 50,000 rows still holds them in memory; very large files need streaming checks and a sample in the preview rather than every row. Server jobs need storage for the uploaded file, a queue, progress reporting and limits per tenant, so one customer's million-row import does not starve everyone else's. Idempotency keys must be stored for longer than any retry or re-run you expect, and a key derived from the file's hash means a person who really wants to import the same file twice has to say so. Fixing the ids at confirmation costs a stored list of ids per job and a second check per row. A change log big enough to undo imports stores the old and new values of every row an import changes, so keep it for a fixed window, longer than a wrong import takes to notice, and say so in the interface.

**Model limits:** bad rows, network failures and closed tabs are independent; a request that fails before the server is always retried safely; people who close the tab always run the whole file again; others edit rows at a constant rate and an edit always moves a row out of the filter; a wrong import's rows are each edited by someone else with the same chance; the backup is the previous night's.

## How it's done in production

- [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180.html): CSV, including quoted fields with commas, quotes and line breaks
- [The Idempotency-Key HTTP header draft](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/): what a server does with repeated and conflicting keys
- [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests): keys, how long they are kept, and saved responses
- [Shopify bulk mutation imports](https://shopify.dev/docs/apps/build/apis/graphql-admin/bulk-operations/imports): staged JSONL uploads, `bulkOperationRunMutation` and per-line results
- [HubSpot: import records](https://knowledge.hubspot.com/import-and-export/import-objects): mapping columns to properties in an importer
- [MDN Web Workers API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) and [`Blob.stream()`](https://developer.mozilla.org/en-US/docs/Web/API/Blob/stream): parsing a large file off the main thread

## Interview angle

1. How would you design a CSV import for 50,000 rows? *Hint:* Check the file in a worker and show a preview, then run a server job in keyed batches. *Follow-up:* What does the person see if they close the tab halfway?
2. Why did row-by-row imports create 2,492 duplicates per import? *Hint:* People ran the file again after closing the tab, and only the browser knew how far it got. *Follow-up:* How would you make a second run of the same file safe?
3. What should an idempotency key for an import batch be made of? *Hint:* The file's hash and the batch number, so a retry or a re-run returns the saved result. *Follow-up:* What if someone really wants to import the same file twice?
4. When is an all-or-nothing import the right choice? *Hint:* Small files where partial data is worse than none; it waited 50 seconds to show errors and hits request time limits as files grow. *Follow-up:* How would you keep all-or-nothing for a large file?
5. What should select all send to the server? *Hint:* The filter, with ids fixed at confirmation and each row checked again: no stale or unseen rows. *Follow-up:* What do you tell the person about rows that were skipped?
6. Why is re-running the filter during a long job a problem? *Hint:* It changed 41.6 rows the person never saw, so the confirmed count was wrong. *Follow-up:* When would that be the behavior you want?
7. How would you undo a wrong import a week later? *Hint:* Restore old values from a change log, skip rows edited since, and list them: 0 edits lost against 7,755. *Follow-up:* How long would you keep the change log?
8. What belongs in the import preview? *Hint:* Column mapping with sample values, valid and invalid counts, errors by line, and a file of rejected rows. *Follow-up:* How do you keep the preview's checks and the server's checks the same?

## Red flags

- Imports driven row by row from a browser tab
- Retries with no idempotency key
- Errors shown only after rows are written
- Line numbers that ignore line breaks inside quoted values
- Select all that means "this page"
- Bulk actions whose changed count differs from the confirmed count, with no explanation
- No way to undo an import except a backup restore

## Challenges

1. **`previewImport`**: given CSV text and fields `{ name, label?, aliases?, required?, type? }`, return `{ mapping, unmapped, rows, errors }` without writing anything. Strip a leading BOM. Parse RFC 4180, which ends records with CRLF, and accept LF too: comma separated, quoted fields that may hold commas, `""` and line breaks; skip empty lines. Map each header (trimmed, any case) to the field whose name, label or alias matches; a field takes the first matching column, and the rest go to `unmapped`. Report `"missing column"` for each required field with no column, on the header's line. For each record, report `"expected N columns, got M"` when the count differs, or check each mapped field: `"required"`, `"not an email"`, `"not a number"`, `"not a date"` (a real `YYYY-MM-DD` date). Rows with no errors go to `rows` as `{ line, values }` with trimmed strings. `line` is the line the record starts on. An unterminated quote ends parsing with `"unterminated quote"` on that record's line.
2. **`planUndo`**: given an import's change log `{ id, before, after }[]` (`before` is `null` for a created row; an id may appear more than once) and the current rows by id, return `{ restore, delete, skipped }` in order of first appearance. Use the first `before` and the last `after` for each id. A row that is gone is skipped as `"deleted since import"`; a row that no longer deep-equals `after` (key order ignored) is skipped as `"edited since import"`; otherwise a created row is deleted and an updated row is restored to `before`.

```bash
npx vitest run --config vitest.challenges.config.ts 122-bulk-imports-and-operations
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-24/122-bulk-imports-and-operations).

## Go further

- [Chapter 10](../../part-02/10-optimistic-ui/) (optimistic UI): what to show before the server confirms
- [Chapter 45](../../part-13/45-forms-and-validation/) (forms and validation): async checks and autosave conflicts
- [Chapter 53](../../part-14/53-client-resilience-patterns/) (client resilience patterns): retries, backoff and idempotency keys
- [Chapter 99](../../part-21/99-sync-engines-and-client-databases/) (sync engines and client databases): edits sent as operations and replayed on the server's latest state
- [Chapter 110](../../part-22/110-background-agents-and-durable-runs/) (background agents and durable runs): jobs that survive closed tabs and deploys
