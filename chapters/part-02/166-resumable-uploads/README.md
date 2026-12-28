# 166 · Resumable Uploads

> Level: L5 · Part 2 · Builds on: 08, 153

## The problem

Ines uploads a video from a train. The signal drops near the end, and the page starts again from zero. A plain upload request has no way to resume, so what left the device before the drop is sent again. In the demo, two drops make a single request send 2.00 times the file. Sent in parts, the same drops cost 1.10 times.

Resuming brings its own bug. If the page remembers only "parts 0 to 4 are done", and the file has changed since, the server ends up with half of the old video and half of the new one, and no request has failed.

## How it works

![Diagram: file, then parts, then server](diagram.svg)

`planParts` cuts the size into ranges, and `file.slice(start, end)` takes each one without reading the rest. The server keeps each part it received whole. After a failure the client asks what the server has, with `have`, and sends only what is missing.

A part number is not proof. `uploadInParts` hashes each local part and compares it with the hash the server reports, so a part is skipped only when the bytes match. The hash also has a practical reason to be per part: `crypto.subtle.digest` has no streaming input, so it needs everything it hashes in memory at once.

Progress counts bytes the server has confirmed. A bar driven by bytes leaving the device moves ahead of the truth and has to jump back after a drop. After a reload the count starts again from zero while saved parts are checked, so label that step as checking.

Save the part size with the upload id. With a different size on resume, no part matches and everything is sent again. Protocols such as tus resume one long request in another way: the server keeps what arrived and tells the client where to continue.

The part size is a trade between the two costs. A drop can waste up to one part, so small parts waste less. Each part is also a request with its own overhead, and storage services set limits: Amazon S3 takes at most 10,000 parts, each from 5 MiB to 5 GiB except the last.

## The code

- [`uploadWhole`](resumable-uploads.ts): the short answer, one request
- [`uploadInParts`](resumable-uploads.ts): ask, compare, send what is missing
- [`createServer`](resumable-uploads.ts) and [`createLink`](resumable-uploads.ts): the server and a connection that drops

## Run it

```bash
npx tsx chapters/part-02/166-resumable-uploads/demo.ts
npx vitest run 166-resumable
```

<!-- demo-output:start -->
```text
MODEL: a 100,000 byte file stands in for a large video, sent in parts of 10,000 bytes
[1/3] The connection drops after 45,000 bytes have gone out, and again after 100,000
upload       bytes sent  times the file
-----------  ----------  --------------
one request  200000      2.00          
in parts     110000      1.10          
[2/3] The page reloads after 5 parts. The reader has since saved over the file: same name, same size
on resume            server ends up with       parts skipped  bytes sent
-------------------  ------------------------  -------------  ----------
skip by part number  old parts mixed with new  5              50000     
skip by hash         the new file              3              70000     
[3/3] The progress bar, when it counts what the server has confirmed
10% 20% 30% 40% 50% 60% 70% 80% 90% 100%

RESULT: the drops cost one request 2.00 times the file and parts 1.10 times.
        skipping by part number gave old parts mixed with new; skipping by hash sent 70000 bytes and gave the new file.
        the confirmed count reached 100% without ever going back.
```
<!-- demo-output:end -->

## Trade-offs

Parts add requests, a session the server must store and clean up, and code on both sides. For an avatar, one request with a retry is simpler and good enough. Hashing costs reading time on a large file and buys a safe resume. Sending several parts at once fills a fast link better, at the price of more memory and a server that must accept them in any order.

**Model limits:** parts go one at a time, the server keeps them in memory, and a drop is a single failed request rather than a long outage, so there is no backoff. The model does not expire old uploads or check the finished file as a whole.

## How it's done in production

- [tus resumable upload protocol 1.0.0](https://tus.io/protocols/resumable-upload): the client asks for the offset with `HEAD` and continues from there
- IETF, [Resumable Uploads for HTTP](https://datatracker.ietf.org/doc/draft-ietf-httpbis-resumable-upload/): a draft in working group last call when checked on 28 December 2026, not yet a standard
- Amazon S3, [multipart upload limits](https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html): part count and part size
- MDN, [`Blob.slice()`](https://developer.mozilla.org/en-US/docs/Web/API/Blob/slice) and [`SubtleCrypto.digest()`](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest)
- MDN, [`XMLHttpRequest.upload`](https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest/upload): upload progress events, for showing movement inside one large part

## Interview angle

1. Design an upload for a 2 GB file on a poor connection. *Hint:* Parts, a session id and a way to ask what arrived. *Follow-up:* What does the server do with uploads that are never finished?
2. How do you choose the part size? *Hint:* Waste per drop against overhead per request and the storage limits. *Follow-up:* Should it change during an upload?
3. The page reloads halfway. How does it resume? *Hint:* Something saved on the device, something asked of the server. *Follow-up:* A plain file input is empty after a reload. Do you ask the user to pick again, or keep a file handle where the browser supports it?
4. How do you know the saved upload belongs to this file? *Hint:* Name, size and date can all match a different file. *Follow-up:* What does checking cost?
5. What does your progress bar measure? *Hint:* Sent and confirmed are different numbers. *Follow-up:* How do you show movement inside one large part?
6. Would you send parts in parallel? *Hint:* A small pool, not all at once. *Follow-up:* What limits the useful number?
7. A part fails five times. What happens? *Hint:* Stop, keep the session and say what the user can do. *Follow-up:* Which errors should not be retried?
8. Should the browser upload to your server or straight to object storage? *Hint:* Bandwidth and short lived permission. *Follow-up:* Who checks the file then?

## Red flags

- Restarting a large upload from zero after any error
- Resuming by file name alone
- A progress bar that reaches 100% before the server has confirmed anything
- Reading the whole file into memory to send one part of it
- Starting every part at once

## Challenges

1. **`choosePartSize`**: given a file size and `{ min, max, maxParts }`, return the smallest part size that stays within the part count, and throw `RangeError` when even the largest part is too small.
2. **`missingRanges`**: given the size and the `[start, end)` ranges the server has, in any order and maybe overlapping, return the gaps in order.

```bash
npx vitest run --config vitest.challenges.config.ts 166-resumable
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-02/166-resumable-uploads).

## Go further

- [Chapter 153](../../part-28/153-concurrency-limits-and-retries/) (concurrency and retries): the pool and the backoff this model leaves out
- [Chapter 08](../08-abort-races-and-stale/) (abort and races): pausing and cancelling what is in flight
- [File uploader design round](../../../interviews/09-file-uploader.md): the same problem as an interview
