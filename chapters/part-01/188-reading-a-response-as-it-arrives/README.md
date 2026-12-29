# 188 · Reading a Response as It Arrives

> Level: L5 · Part 1 · Builds on: 05, 08, 87

## The problem

An export of 200,000 rows comes down as one JSON object per line. `await response.text()` shows nothing until the last byte, and holds the whole file in memory while it does. So someone reads `response.body` chunk by chunk, decodes each chunk and splits it on newlines. It works on a fast local network. In production a chunk ends in the middle of a line, or in the middle of a character.

The demo cuts 56 bytes of three records in two, at each of 55 places. Parsing each chunk throws at 50 of them. Keeping a text buffer but decoding each chunk on its own never throws and returns wrong names at 4 of them: a `ë` cut in half becomes two replacement characters, and the line is still valid JSON.

## How it works

![Diagram: Bytes arrive, then Decode across chunks, then One record at a time](diagram.svg)

**Decode as one stream.** [`readLines`](reading-a-response-as-it-arrives.ts) uses one `TextDecoder` with `{ stream: true }`, which holds the first bytes of a character until the rest arrives. It splits the text on `\n`, keeps the last piece until a newline or the end arrives, and drops a `\r`. A line longer than `maxLength` throws, so a body with no newline cannot grow without limit. `readRecords` parses each line and names the number of a line that is not JSON.

**Let the reader set the pace.** A `ReadableStream` with a `pull` method is asked for more only when its queue has room. `pushedBody` enqueues 100 chunks at once; `pulledBody` waits to be asked. After three records the first has sent all 100 and the second 4. This is backpressure. It holds only while every link waits: a source that enqueues without waiting to be asked, or a `tee()` with one branch left unread, turns it back into buffering. A `TransformStream` that passes chunks on one for one is paced for you; one that turns a single chunk into thousands holds them all. For `fetch`, the standard has the browser ask for the download to pause when its buffer passes a limit it chooses, and lets it ignore that, so do not count on a slow reader to slow a server.

**Stop means cancel.** Leaving a loop over `readLines` early runs the generator's `finally`, which calls `reader.cancel()`, and the source is told to stop. `releaseLock()` only gives up the reader: the demo's source never hears about it. An `AbortController` passed to `fetch` also stops the body, and is the way to stop from outside the loop (chapter 08). It stops the bytes, not the lines already split from the last chunk: if your loop awaits between rows, check `signal.aborted` inside it.

**Show only what you know.** `Content-Length` counts the bytes of the message as it was sent. `fetch` hands you the body after content decoding, so for a gzipped response the two measure different things, and the demo's naive figure reads 400%. `fractionDone` returns `null` when `Content-Encoding` is set or the length is missing. Across origins, `Content-Length` is readable but `Content-Encoding` is hidden unless the server lists it in `Access-Control-Expose-Headers`, so it also returns `null` for a cross-origin response. Show the bytes or the rows received instead.

## The code

- [`readLines` and `readRecords`](reading-a-response-as-it-arrives.ts): text and values from bytes
- [`countBytes`](reading-a-response-as-it-arrives.ts): a `TransformStream` that watches without changing
- [`fractionDone`](reading-a-response-as-it-arrives.ts): a percentage, or `null`
- [`pulledBody` and `pushedBody`](reading-a-response-as-it-arrives.ts): two sources to compare

In an app the call looks like this:

```ts
const response = await fetch("/export.ndjson", { signal });
if (!response.ok || !response.body) throw new Error(`export failed: ${response.status}`);
for await (const row of readRecords(response.body)) addRow(row);
```

## Run it

```bash
npx tsx chapters/part-01/188-reading-a-response-as-it-arrives/demo.ts
npx vitest run chapters/part-01/188-reading-a-response-as-it-arrives
```

<!-- demo-output:start -->
```text
MODEL: a response body as a byte stream, cut and paced by the demo
[1/4] A chunk can end anywhere
reader                                 right  throws  wrong, no error
-------------------------------------  -----  ------  ---------------
parse each chunk                       5      50      0              
buffer lines, decode each chunk alone  51     0       4              
readRecords                            55     0       0              

RESULT: 56 bytes cut in two at each of 55 places
[2/4] Who decides how fast
source             records read  chunks sent
-----------------  ------------  -----------
pushes everything  3             100        
waits to be asked  3             4          

RESULT: a slow reader of a source that waits holds a few chunks, not the file
[3/4] Stopping when you have what you came for
how the reader stopped            source told to stop  still locked
--------------------------------  -------------------  ------------
break out of for await            yes                  no          
read three chunks, releaseLock()  no                   no          

RESULT: releasing the lock is not cancelling: the source is never told to stop
[4/4] A percentage you can defend
response             bytes read  bytes / Content-Length  fractionDone       
-------------------  ----------  ----------------------  -------------------
plain, half way      600         50%                     50%                
gzip, all of it      4800        400%                    unknown: show bytes
no length (chunked)  4800        no number               unknown: show bytes

RESULT: with 4800 bytes decoded from 1200 sent, dividing reads 400%
```
<!-- demo-output:end -->

## Trade-offs

Lines are the simplest framing that can be cut anywhere and put back: each record is complete by itself, and a failed download keeps the rows already read. The price is that a consumer must cope with half a result, so decide what the screen says when the stream fails at row 40,000. A single JSON array needs a streaming parser to do the same job. For a few hundred rows, `response.json()` is shorter and has none of these failure cases, so stream when the wait or the memory is large enough to notice. Adding rows to the page one at a time costs more than parsing them: batch the writes and yield between batches (chapter 05).

**Model limits:** the sources are in memory, so there is no network, no buffering in the browser or a proxy, and no timing; chunk sizes are chosen by the demo; only UTF-8 is read; `maxLength` counts UTF-16 code units, not bytes; and a server or proxy that buffers or compresses in large blocks can delay every line until the end, which no client code can see coming.

## How it's done in production

- [Streams](https://streams.spec.whatwg.org/): readable and transform streams, queues, backpressure and cancel
- [Encoding](https://encoding.spec.whatwg.org/): what `stream: true` keeps between calls
- [Fetch](https://fetch.spec.whatwg.org/): content decoding, suspension and the CORS-safelisted response headers
- [RFC 9110: Content-Length](https://www.rfc-editor.org/rfc/rfc9110.html#name-content-length): what the number counts
- [MDN: `ReadableStream`](https://developer.mozilla.org/en-US/docs/Web/API/ReadableStream): async iteration cancels on exit by default; check support before using it on the stream itself
- [MDN: `TextDecoderStream`](https://developer.mozilla.org/en-US/docs/Web/API/TextDecoderStream): the built-in decoding transform, to pipe through instead of decoding by hand

## Interview angle

1. You split each chunk on newlines and parse the pieces. It works locally and fails in production. Why? *Hint:* Chunk boundaries have nothing to do with your records. *Follow-up:* How would you reproduce it on purpose?
2. A few names arrive with strange characters, and nothing throws. What happened? *Hint:* A character can be more than one byte. *Follow-up:* What does `stream: true` change?
3. What is backpressure, and what breaks it? *Hint:* A source that pushes without looking at `desiredSize`. *Follow-up:* Where can data still pile up although your code waits?
4. The user leaves the page section while a large download runs. What do you do? *Hint:* Cancel the reader or abort the fetch. *Follow-up:* Why is releasing the lock not enough?
5. Product wants a progress bar for this export. What can you promise? *Hint:* Compare what the length header counts with what you read. *Follow-up:* What can the server send to make an honest bar possible?
6. The stream fails halfway. What does the user see? *Hint:* Keep what arrived, say it is incomplete, offer to resume or retry. *Follow-up:* What must the API give you to resume?
7. Rows arrive faster than you can draw them. What now? *Hint:* Batch, yield, and draw only what is visible. *Follow-up:* Which part of that does backpressure solve?
8. When would you not stream? *Hint:* Small responses, or a consumer that needs everything before it can do anything. *Follow-up:* What measurement would change your mind?

## Red flags

- A new `TextDecoder` for each chunk
- Splitting or parsing a chunk as if it were a whole message
- Ending a read early without cancelling
- A percentage computed from `Content-Length` with no look at `Content-Encoding`
- A custom source that enqueues everything in `start`
- No limit on how long one record may be

## Challenges

1. **`createDelimiterStream`**: given a delimiter of one or more characters, return a `TransformStream` from text chunks to the pieces between delimiters, even when a delimiter is cut across chunks. Emit each piece as soon as its delimiter has arrived. Keep empty pieces, drop an empty last one, and throw a `RangeError` for an empty delimiter.
2. **`stallAfter`**: `stallAfter(body, ms, clock)` returns a byte stream that errors with a `TimeoutError` and cancels `body` when one read waits longer than `ms`. Time counts only while someone is waiting: a slow consumer is not a stalled server.

```bash
npx vitest run --config vitest.challenges.config.ts 188-reading-a-response-as-it-arrives
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-01/188-reading-a-response-as-it-arrives).

## Go further

- [Chapter 87](../../part-20/87-streaming-llm-output/) (streaming LLM output): the same boundaries, for server sent events and half written Markdown
- [Chapter 08](../../part-02/08-abort-races-and-stale/) (abort, races and stale): stopping a request from outside
- [Chapter 05](../05-long-tasks-and-yield/) (long tasks): yielding while you draw what arrived
