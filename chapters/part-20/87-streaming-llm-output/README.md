# 87 · Streaming LLM Output

> Level: L4 · Part 20 · Builds on: 28, 05, 02

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/87-streaming-llm-output/). Bug cases on this topic: [Million-Row Export Without Freezing Chrome](https://frontendcasebook.com/csv-export-main-thread/), [Streaming Tokens Without Layout Thrash](https://frontendcasebook.com/streaming-tokens-ui-buffer/).
<!-- casebook:end -->

## The problem

A chat panel streams a model's answer as Server-Sent Events, one small event per token. The first version calls `JSON.parse` on whatever each network read contains, appends the token to a string, re-parses the whole markdown answer and sets `innerHTML`, once per token. Three things go wrong. Network reads end at arbitrary byte offsets, so events arrive cut in half: in this chapter's run, splitting each read on blank lines loses 180 of 817 events. Re-parsing the whole answer for every token is quadratic: 1,682,157 characters parsed for a 4,150-character answer, which keeps a low-end phone's main thread busy for 81% of the 9.4-second stream, so typing the next question waits behind renders. And the user sees `**`, stray backticks and half-written links flash on screen until the closing marker arrives. Pressing Stop hides the output but keeps downloading.

## How it works

![Diagram: network chunks, then SSE line parser, then frame batcher](diagram.svg)

`answer` builds a markdown reply with paragraphs, bold and inline code, a list, links and two fenced code blocks, each with a blank line inside. `tokenize` splits it the way a subword tokenizer does, with markup characters such as `**`, backticks and `](` arriving as their own tokens. `schedule` groups the 817 tokens into 232 network chunks 15 to 65 ms apart, and `onTheWire` encodes one SSE event per token and cuts the byte stream at arbitrary offsets, so frames straddle network reads.

**Parsing.** `naiveParse` splits each network read on blank lines and parses each piece: 362 pieces fail and 180 tokens are lost. `createSseParser` keeps a line buffer: it carries a partial line to the next read, collects `data:` lines, dispatches on a blank line, and ignores comments and other fields. It recovers all 817, for any split of the wire (the property test checks 40 random splits). This minimal parser assumes LF line endings, which is what AG-UI's HTTP binding requires (chapter 88); a general client must accept the full SSE grammar, which is challenge 1.

**Rendering.** `simulateRender` runs one main thread with an illustrative cost per render: parsing at 0.0004 ms per character plus a 1.5 ms commit on a mid-tier laptop, four times both on a low-end phone (chapter 83). Rendering per token re-parses everything 817 times. Rendering per frame, as a `requestAnimationFrame` callback would, batches the tokens that arrived since the last frame: 231 renders, and the low-end phone is busy for 2,147 ms instead of 7,593. Incremental parsing goes further: `blocks` splits the text into finished blocks and the one open block at the end, keeping a fenced code block whole across its blank lines, so finished blocks are parsed once and frozen. Parsed characters fall to 30,616 and busy time to 1,435 ms (15% of the stream).

**The tail.** `rawMarkersVisible` checks the open block for an unclosed `**`, backtick or link. 43 of 231 frames show raw markdown even when batched, because batching changes how often you render, not what the tail looks like. Challenge 2 holds the unclosed part back until it closes.

**Stopping.** `stopAt` compares hiding the output with aborting the request. Stopping at 40% without aborting still downloads and parses 498 tokens (12,535 bytes); an `AbortController` passed to `fetch` stops the transfer and cancels the request, so a server that watches for that can stop generating tokens nobody will read.

## The code

- [`answer`, `tokenize`, `schedule`, `onTheWire`](streaming-llm-output.ts): a markdown answer, subword-like tokens, and SSE frames cut at arbitrary network reads
- [`naiveParse`, `createSseParser`](streaming-llm-output.ts): splitting reads on blank lines against a line-buffered SSE parser
- [`blocks`, `rawMarkersVisible`](streaming-llm-output.ts): finished blocks and the open block, fence-aware, and unclosed markup at the tail
- [`DEVICES`, `STRATEGIES`, `simulateRender`](streaming-llm-output.ts): render per token, per frame, and per frame with incremental parsing
- [`stopAt`](streaming-llm-output.ts): what Stop costs with and without aborting the request

## Run it

```bash
npx tsx chapters/part-20/87-streaming-llm-output/demo.ts
npx vitest run 87-streaming-llm-output
```

<!-- demo-output:start -->
```text
MODEL: a 4150-character markdown answer streamed as 817 tokens in 232 network chunks over 9.4 s, one SSE event per token
[1/3] Turning network reads back into events
parser                                                   events recovered  parse failures  text matches
-------------------------------------------------------  ----------------  --------------  ------------
JSON.parse on each read, split on blank lines            637 of 817        362             false
line buffer that carries partial lines to the next read  817 of 817        0               true
[2/3] Rendering the stream: parse the markdown and commit to the DOM (illustrative costs per device)
device           render                  renders  characters parsed  main thread busy (share of stream)  longest task  last token painted after arrival  renders showing raw markdown
---------------  ----------------------  -------  -----------------  ----------------------------------  ------------  --------------------------------  ----------------------------
mid-tier laptop  per token               817      1,682,157          1898 ms (20%)                       3.2 ms        6 ms                              162
mid-tier laptop  per frame               231      475,401            537 ms (6%)                         3.2 ms        17 ms                             43
mid-tier laptop  per frame, incremental  231      30,616             359 ms (4%)                         1.6 ms        16 ms                             43
low-end phone    per token               817      1,682,157          7593 ms (81%)                       12.6 ms       96 ms                             162
low-end phone    per frame               231      475,401            2147 ms (23%)                       12.6 ms       27 ms                             43
low-end phone    per frame, incremental  231      30,616             1435 ms (15%)                       6.6 ms        21 ms                             43
[3/3] The user presses Stop 40% of the way through
on Stop                                  tokens still downloaded and parsed  bytes after Stop
---------------------------------------  ----------------------------------  ----------------
hide the output, keep reading            498                                 12,535
abort the fetch with an AbortController  0                                   0

RESULT: splitting reads on blank lines loses 180 of 817 events (362 parse failures); a line buffer recovers all 817.
        on a low-end phone, a render per token keeps the main thread busy for 7,593 ms of the 9.4 s stream (81%); one render per frame cuts it to 2,147 ms, and parsing only the open block to 1,435 ms (30,616 characters parsed instead of 1,682,157).
        43 of 231 frames on the laptop show raw markdown (an unclosed **, backtick or link); Stop without abort still downloads 498 tokens.
```
<!-- demo-output:end -->

## Trade-offs

Rendering per frame adds up to one frame of latency to each token, which nobody can see, and removes most of the work. Incremental parsing needs a parser that can freeze finished blocks, or a block splitter in front of an ordinary parser as here; it is wrong if a later token can change an earlier block, which markdown allows in a few cases (a list item after a blank line makes the whole list loose, a link reference definition at the end), so streaming parsers handle those, accept a rare re-render, or leave them out, as streaming-markdown does with reference-style links. Holding back unclosed markup removes flicker but delays a few characters, and holding too much (a stray `*` used as multiplication) makes text appear to stall. Sanitise the combined output, not each chunk: a dangerous tag can be split across chunks (chapter 22). Aborting is almost free on the client, but the server must notice the cancelled request to stop generating.

**Model limits:** costs are linear and illustrative, one commit costs the same regardless of how much changed, a per-token render counts as painted when it finishes though a browser paints only at its next frame, tokens arrive 1 to 6 at a time, 15 to 65 ms apart, the tokenizer is a regex rather than a real subword vocabulary, the markdown check looks only for `**`, backticks and links, and layout, syntax highlighting and garbage collection are ignored.

## How it's done in production

- [WHATWG HTML: server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html): the event stream grammar: line endings, `data`, `id`, `event`, `retry` and comments
- [MDN: using readable streams](https://developer.mozilla.org/en-US/docs/Web/API/Streams_API/Using_readable_streams) and [MDN: TextDecoderStream](https://developer.mozilla.org/en-US/docs/Web/API/TextDecoderStream): reading a `fetch` body incrementally, the way an SSE client over POST does
- [Chrome for Developers: best practices to render streamed LLM responses](https://developer.chrome.com/docs/ai/render-llm-responses): avoid re-parsing everything into `innerHTML`; use a streaming markdown parser and a sanitiser on the combined output
- [MDN: AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController) and [MDN: requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame): stopping the request and batching renders per frame
- [CommonMark: fenced code blocks](https://spec.commonmark.org/0.31.2/#fenced-code-blocks) and [AG-UI: HTTP and Server-Sent Events binding](https://docs.ag-ui.com/spec/1.0/basic/transports/http-sse): why a blank line inside a fence does not end the block, and an agent protocol that pins exactly one JSON event per SSE event, with LF line endings

## Interview angle

1. Why does calling `JSON.parse` on each network read lose events? *Hint:* Reads end at arbitrary byte offsets, so an SSE frame can arrive in two reads; here 180 of 817 events were lost. Keep a line buffer and dispatch on the blank line. *Follow-up:* What changes when the stream is binary, such as length-prefixed protobuf frames?
2. Why not re-render the whole message for every token? *Hint:* Re-parsing grows with the answer, so total work is quadratic: 1.68 million characters for a 4,150-character answer, 81% of the stream busy on a low-end phone. *Follow-up:* How would you measure this in the field?
3. How do you batch streamed tokens? *Hint:* Append to a buffer as events arrive and render once per animation frame; 817 tokens became 231 renders. *Follow-up:* What if the tab is in the background and frames stop?
4. How does incremental markdown parsing work? *Hint:* Split into finished blocks and the open block at the end, freeze finished blocks, and re-parse only the open one; parsed characters fell from 475,401 to 30,616. *Follow-up:* Which markdown constructs can change an earlier block?
5. How do you stop raw markdown flashing during streaming? *Hint:* Hold back an unclosed `**`, backtick or link at the tail until it closes; 43 of 231 frames showed raw markup otherwise. *Follow-up:* What do you do with code fences?
6. What should the Stop button do? *Hint:* Abort the fetch with an `AbortController`; hiding the output still downloaded 498 tokens. *Follow-up:* How does the server learn the client stopped, and why does that matter for cost?
7. How do you keep streamed model output safe to render? *Hint:* Treat it as untrusted user content: parse, then sanitise the combined HTML, never per chunk, and never interpolate it into `innerHTML` unsanitised. *Follow-up:* How does this change if the model can call tools (chapter 89)?
8. How should scrolling behave while an answer streams? *Hint:* Stick to the bottom only if the user is already there, keep the input responsive, and announce completion to screen readers instead of every token. *Follow-up:* How do you avoid layout shift as blocks complete?

## Red flags

- `JSON.parse` on raw network chunks instead of a line-buffered SSE parser
- Re-parsing and re-rendering the whole answer for every token
- Raw `**`, backticks and partial links visible during streaming
- A Stop button that hides output but leaves the request running
- Sanitising each chunk separately, or not at all

## Challenges

1. **`parseSse`**: parse the full SSE grammar across network reads: CRLF, CR and LF line endings (including a CR at the end of one read), a leading byte order mark, comments, `event`, `id` (ignoring values containing NUL), numeric `retry`, multi-line `data`, a field with no colon, and discarding an event that never got its blank line.
2. **`guardTail`**: split the text into what to show and what to hold back: the earliest unclosed `**`, backtick or link in the open block, and nothing when the open block is a fenced code block.

```bash
npx vitest run --config vitest.challenges.config.ts 87-streaming-llm-output
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-20/87-streaming-llm-output).

## Go further

- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): reconnecting SSE and WebSockets, and why replay needs event ids
- [Chapter 05](../../part-01/05-long-tasks-and-yield/) (long tasks and yield): keeping input responsive while work runs
- [Chapter 88](../88-ag-ui-event-protocol/) (the AG-UI event protocol): the events an agent streams besides text
- [Chapter 22](../../part-05/22-xss-safe-html/) (XSS-safe HTML): sanitising what you render
