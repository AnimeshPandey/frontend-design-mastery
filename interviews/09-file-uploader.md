# Interview 09 · Design a resumable file uploader

> 45-minute frontend system design mock. Chapters: 05, 08, 10, 20, 22, 27.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | File size, pause and resume, devices, scanning |
| Estimate | 5 | Chunk count, hashing cost, concurrency |
| API and client model | 5 | Init, chunk upload, complete, resume state |
| Component tree | 10 | Dropzone, queue, scheduler, progress |
| Deep dives | 15 | Hashing, cancel, optimistic row, filename safety, responsiveness |
| Wrap | 5 | Resume rules, failure modes |

## Clarifying questions

1. How large are files? → Up to 5 GB videos, so nothing can be read into memory at once.
2. Must uploads resume? → Yes, after a pause, a dropped connection or a page reload.
3. Which devices? → Desktop and mobile, where the OS may suspend the tab.
4. Is there virus scanning? → Yes, asynchronously after upload, so a file shows as processing.
5. Do users upload several files? → Up to 10 at once, with a global concurrency limit.
6. Is integrity checked? → Yes, each chunk and the whole file carry a checksum.
7. What does the user see? → A row per file with progress, pause, cancel and an error state.
8. Who can see filenames? → Other users, so names are untrusted.
9. Which network limits apply? → Chunk requests should adapt to slow links.

## Client-cost estimate

- **Chunks:** 5 GB divided into 8 MB chunks is 640 chunks, uploaded 3 to 4 at a time, so a file produces roughly 640 requests.
- **Hashing:** hashing 5 GB on the main thread would be a very long task, so checksums run in workers.
- **Progress:** a per-chunk progress callback can fire hundreds of times per second, so batch updates to once per frame.
- **Memory:** read each chunk with `Blob.slice` and release it after sending, so memory stays near one chunk per slot.

## API and client model

- `POST /upload/init` returns an upload id, the chunk size and the chunks already stored, which is the resume state.
- `PUT /upload/:id/chunks/:n` sends one chunk with its checksum and is idempotent per chunk number.
- `POST /upload/:id/complete` assembles the file and returns its processing status.
- Client state: a queue of files, per-file chunk status, an AbortController per file and a persisted upload id for resume.

## Component tree

```text
UploaderRoute
  Dropzone (drag and drop + file input)
  UploadQueue
    UploadRow (name as text, progress, pause, cancel, status)
  ChunkScheduler (concurrency pool, retry with backoff)
  HashWorkerPool
```

## Deep dives

- [05 long tasks and yield](../chapters/part-01/05-long-tasks-and-yield/): a single 10,000 ms task becomes chunks with a longest span of 8 ms over 1,249 yields, so any main-thread work between chunks must yield to keep the page responsive.
- [27 web workers](../chapters/part-06/27-web-workers/): the same job blocks the main thread for 220 ms locally and 2 ms through a pool, so checksums run in a worker pool and results come back by message.
- [08 abort, races and stale results](../chapters/part-02/08-abort-races-and-stale/): 1 request is aborted and 0 remain in flight, so cancelling a file aborts its in-flight chunks and a retry never resurrects them.
- [10 optimistic UI](../chapters/part-02/10-optimistic-ui/): an optimistic row paints at 0 ms against 200 ms pessimistically, so the file appears in the list immediately with a queued state.
- [22 XSS and safe HTML](../chapters/part-05/22-xss-safe-html/): the innerHTML path ran 1 sink execution and textContent 0, so filenames are rendered as text and never as markup.
- [20 web vitals](../chapters/part-04/20-web-vitals/): INP rises from 40 ms to 260 ms when a long task overlaps a click, so measure responsiveness while an upload is running, not only before it starts.

## Accessibility and security

Expose progress with a labelled progress element and announce completion and errors politely, make pause and cancel reachable by keyboard, and name each button with its file. Validate type and size on the server as well as the client, scan uploads, never trust the filename or content type, and use short-lived signed upload URLs or an authenticated endpoint so chunk requests cannot be replayed by others.

## Wrap

Persist the upload id so a reload resumes from the stored chunks, retry failed chunks with backoff but never after a cancel, and adapt chunk concurrency to the connection. Track bytes per second, chunk retry rate, resume success rate and INP during uploads.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Uploads in chunks with resume, limits concurrency and reports progress per file.
- **Senior:** Hashes in a worker so the page stays responsive, and validates type and size before upload.
- **Senior:** Handles cancel, retry and network loss without orphaned uploads.
- **Staff:** Uses signed direct-to-storage uploads so application servers never carry file bytes.
- **Staff:** Defines the upload session API (create, append, complete) that every product uses.
- **Staff:** Tracks completion rate and time per megabyte by network type, with alerts.
- **Principal:** Decides storage, retention and scanning policy across products, with cost per terabyte.
- **Principal:** Weighs a managed upload service against building one, including support for very large files.
- **Principal:** Sets limits per plan and records why, because limits shape product pricing.

## Red flags

- Reading the whole file into memory
- Hashing or checksumming on the main thread
- No resume, so a drop restarts a 5 GB upload
- Retrying chunks after the user cancelled
- Rendering filenames as HTML

## Follow-ups

1. How do you choose the chunk size and the concurrency?
2. What do you do if the server's stored chunks disagree with your state?
3. How does the OS suspending a mobile tab change the design?
4. How would you show an accurate time-remaining estimate?
5. What would you change for uploads straight to object storage?
6. How would you test resume with a fake network?
