# 112 · Models in the Browser

> Level: L5 · Part 22 · Builds on: 39, 83, 27

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/112-models-in-the-browser/). Bug cases on this topic: [Client-Side vs Server-Side Embedding Search](https://frontendcasebook.com/embedding-search-sidebar/).
<!-- casebook:end -->

## The problem

A writing app wants an AI feature that summarises and rewrites drafts. Legal would prefer drafts never leave the device; finance would like the cloud bill to shrink. Browsers now ship small models, and WebGPU can run open models in a page, so the team tried running everything on the device:

- **The built-in model only reached 29.9% of people.** Chrome's built-in model needs a desktop with more than 4 GB of GPU memory (or 16 GB of RAM and 4 cores) and 22 GB of free disk; most sessions did not qualify, and those that did often had to download it first: a median of 71.4 s before the first answer.
- **A WebGPU model reached 57.3%,** after a 1.5 GB download: a median of 115.1 s to the first answer.
- **Downloading the model when the page loaded** spent 780.1 GB per 1,000 sessions on people who never used the feature, and 161.7 GB over metered connections.
- **The small model was worse at reasoning.** Running every request on it passed 80.1% of the evaluation, against 93.4% in the cloud.

On-device models are a capability to detect and use where it exists, the way chapter 83 adapts to device tiers, not a replacement for the server.

## How it works

![Diagram: detect the path, then download with care, then route by task](diagram.svg)

**Detect the path per device, and keep the cloud as the floor.** `path` runs 10,000 sessions four ways. Using the built-in model where it exists and the cloud elsewhere, including while the built-in model downloads, reaches 100.0% of people with a 1.5 s first answer and cuts the cloud bill from $27.01 to $22.20. The privacy gain is real but partial: 82.2% of requests still leave the device, because most devices cannot run the model. For text that must not leave, the feature is off where the device cannot run it.

Chrome's built-in APIs share one pattern. Each has `availability()`, which returns `unavailable`, `downloadable`, `downloading` or `available`, and `create()`, which needs a click or key press (user activation) if the model still has to download, and takes a `monitor` whose `downloadprogress` events report progress. The Summarizer, Translator and Language Detector APIs are stable on desktop from Chrome 138; Chrome's status table lists the Prompt API for the web from Chrome 148 and for extensions from 138, while the Writer, Rewriter and Proofreader APIs are still in trials. The Prompt API reports `contextUsage` and `contextWindow` per session; when a prompt overflows the window it drops the oldest turns, and throws a `QuotaExceededError` if that cannot make room. In this repository's lab for chapter 108, Playwright's Chromium exposed `LanguageModel`, `Summarizer`, `Translator` and `LanguageDetector`, and Firefox and WebKit exposed none of them: detect every time.

**Download on first use, let the cloud answer meanwhile, and resume.** `download` tries four policies for the WebGPU model:

- **On page load** spends 780.1 GB per 1,000 sessions on people who never used the feature, 161.7 GB on metered connections, and 28.8 GB on downloads cut off when the session ended.
- **On first use, waiting** spends nothing on non-users but makes people wait a median of 116.2 s.
- **On first use, with the cloud answering meanwhile,** answers in 1.5 s.
- **Only on unmetered connections, resuming partial downloads** with HTTP Range requests, spends 0.0 GB on metered connections and loses 0.0 GB to cut-off downloads.

Weights live in the Cache API, IndexedDB or the origin private file system (WebLLM can use all three). Storage is best-effort by default and the browser may evict it under pressure, least recently used first; `navigator.storage.persist()` asks to keep it, and `navigator.storage.estimate()` reports room. Chromium lets an origin use up to about 60% of the disk; Firefox's best-effort limit is the smaller of 10% of the disk or 10 GiB. A WebGPU model's inference runs in a Web Worker (chapter 27) so the page stays responsive; Chrome's built-in APIs are not available in workers.

**Route by task, and check what the small model returns.** `routeTasks` sends 1,000 requests four ways. Summaries, translation and labels suit a small model; reasoning does not. Routing reasoning to the cloud passes 89.4% with 234 cloud calls. Adding a cheap local check (the output parses, has the right length, is in the right language) and sending failures to the cloud passes 94.9% with 304, slightly above sending everything to the cloud, because a request that fails the check gets a second attempt.

## The code

- [`sessions`, `PATHS`, `path`](models-in-the-browser.ts): where the model runs, and who can use the feature
- [`DOWNLOAD`, `download`](models-in-the-browser.ts): when to download model weights
- [`tasks`, `ROUTE`, `routeTasks`](models-in-the-browser.ts): which requests run on the device

## Run it

```bash
npx tsx chapters/part-22/112-models-in-the-browser/demo.ts
npx vitest run 112-models-in-the-browser
```

<!-- demo-output:start -->
```text
MODEL: a writing app with an AI feature; a cloud call takes 1.5 s and costs $0.002, an on-device answer 0.8 s once the model is there; a WebGPU model is 1.5 GB
[1/3] 10,000 sessions: 30% meet the built-in model's requirements (40% of those already have it), 70% have WebGPU, 25% use the feature
where the model runs                                                            people who can use the feature  median seconds to the first answer  cloud cost  requests whose text left the device
------------------------------------------------------------------------------  ------------------------------  ----------------------------------  ----------  -----------------------------------
call the cloud for every request                                                100.0%                          1.5                                 $27.01      100.0%
the built-in model only                                                         29.9%                           71.4                                $0.00       0.0%
a WebGPU model downloaded on first use                                          57.3%                           115.1                               $0.00       0.0%
the built-in model where it exists, the cloud elsewhere and while it downloads  100.0%                          1.5                                 $22.20      82.2%
[2/3] When to download the WebGPU model, in the same sessions; 15% are on metered connections, and sessions last 1-60 minutes
when the model downloads                                             GB downloaded by people who never used it, per 1,000 sessions  GB over metered connections, per 1,000  GB lost to cut-off downloads, per 1,000  median seconds to the first answer
-------------------------------------------------------------------  -------------------------------------------------------------  --------------------------------------  ---------------------------------------  ----------------------------------
download when the page loads                                         780.1                                                          161.7                                   28.8                                     0.8
download on first use and wait                                       0.0                                                            40.3                                    5.9                                      116.2
download on first use; the cloud answers meanwhile                   0.0                                                            40.3                                    5.9                                      1.5
the same, only on unmetered connections, resuming partial downloads  0.0                                                            0.0                                     0.0                                      1.5
[3/3] 1,000 requests: 40% summaries, 20% translations, 15% labels, 25% reasoning; the small model passes 45-92% depending on the task, the cloud model 90-97%
which requests run on the device                                          answers that pass the evaluation  cloud calls per 1,000  median seconds
------------------------------------------------------------------------  --------------------------------  ---------------------  --------------
on-device for everything                                                  80.1%                             0                      0.8
the cloud for everything                                                  93.4%                             1000                   1.5
on-device for summaries, translation and labels; the cloud for reasoning  89.4%                             234                    0.8
the same, sending to the cloud when a local check fails                   94.9%                             304                    0.8

RESULT: the built-in model alone reached 29.9% of people and a WebGPU model 57.3%, with a median 115.1 s first answer; using the built-in model where it exists and the cloud elsewhere reached 100.0% at 1.5 s, cutting cloud cost from $27.01 to $22.20
        downloading on page load spent 780.1 GB per 1,000 sessions on people who never used the feature and 161.7 GB on metered connections; downloading on first use with the cloud answering meanwhile spent none on non-users and answered in 1.5 s, and resuming on unmetered connections lost 0.0 GB
        the small model for everything passed 80.1% and the cloud 93.4%; routing reasoning to the cloud passed 89.4% with 234 cloud calls, and also sending failed local checks there passed 94.9% with 304
```
<!-- demo-output:end -->
## Trade-offs

On-device models save cloud cost and keep text on the device, but only on devices that can run them, and the app still needs the cloud path, its evaluation, and a second set of prompts tuned for a smaller model. A WebGPU model gives you control of the model and its version, at the cost of gigabytes per origin, cache eviction you do not control, and GPU memory the rest of the page also wants. The built-in model costs you nothing to ship but Chrome swaps in new versions on its own schedule, so its evaluations have to run against each one. Escalating on a failed local check is only as good as the check.

**Model limits:** device shares, model sizes, bandwidths and pass rates are illustrative; the built-in model's download time is modelled like the WebGPU model's; a cut-off download is lost unless resumable; the cloud answers in a fixed 1.5 s; the local check catches 70% of failed on-device answers.

## How it's done in production

- [Chrome: built-in AI APIs](https://developer.chrome.com/docs/ai/built-in-apis) and [getting started](https://developer.chrome.com/docs/ai/get-started): which APIs are stable, hardware requirements, `availability()` and user activation
- [Chrome: Prompt API](https://developer.chrome.com/docs/ai/prompt-api), [Summarizer API](https://developer.chrome.com/docs/ai/summarizer-api) and [Translator API](https://developer.chrome.com/docs/ai/translator-api): sessions, context windows, download progress and streaming
- [The Prompt API draft spec](https://webmachinelearning.github.io/prompt-api/) and [MDN: Translator](https://developer.mozilla.org/en-US/docs/Web/API/Translator): the API as specified and documented outside Chrome
- [WebLLM](https://github.com/mlc-ai/web-llm), [Transformers.js](https://huggingface.co/docs/transformers.js/index) and [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/): running open models with WebGPU or WebAssembly
- [WebNN](https://www.w3.org/TR/webnn/) and [MDN: WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API): the lower-level APIs underneath
- [MDN: storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) and [Range requests](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests): where weights live, and resuming their download

## Interview angle

1. Should we run our AI feature on the device? *Hint:* Where the device can: the built-in model alone reached 29.9% of people; with the cloud as the floor, 100.0%. *Follow-up:* Which features must stay off rather than fall back?
2. How do you detect whether a built-in model can be used? *Hint:* `availability()`: `unavailable`, `downloadable`, `downloading` or `available`, every time. *Follow-up:* Why does `create()` need a user gesture?
3. When should model weights download? *Hint:* On first use, unmetered, resumable: on page load spent 780.1 GB per 1,000 sessions on people who never used the feature. *Follow-up:* What does the person see meanwhile?
4. Where do you store a 1.5 GB model, and will it still be there tomorrow? *Hint:* Cache API, IndexedDB or OPFS, best-effort unless `persist()` is granted. *Follow-up:* How do you show the space it uses?
5. Which tasks suit a small on-device model? *Hint:* Summaries, translation, labels; reasoning passed 45% here against 90% in the cloud. *Follow-up:* How would you find that out for your own tasks?
6. How do you combine a small model and a large one? *Hint:* Route by task and escalate on a failed local check: 94.9% with 304 cloud calls per 1,000. *Follow-up:* What makes a good local check?
7. What changes in your evaluations when the model ships with the browser? *Hint:* Chrome updates the model on its own schedule, without a deploy of yours. *Follow-up:* How would you catch a regression?
8. How do you keep inference from freezing the page? *Hint:* Run a WebGPU model in a Web Worker, stream results, and cancel when the input changes. *Follow-up:* What can you not do from a worker?

## Red flags

- Calling a built-in AI API without checking `availability()`
- Downloading gigabytes of weights on page load
- Downloads over metered connections without asking
- Restarting a cut-off download from zero
- A feature that only works on high-end desktops, with no fallback
- Inference on the main thread
- Assuming the built-in model's behaviour stays the same across model updates

## Challenges

1. **`choosePath`**: decide where a request runs, taking the first rule that applies: the built-in model if it is `available` and the task fits it; the built-in model if it is `downloadable` or `downloading`, the task fits, the device is online and the person can wait (download only when `downloadable`); a WebGPU model that is cached; a WebGPU model to download if the device has WebGPU, is online on an unmetered connection, the person can wait and free storage is at least 1.2 times the model's size; the cloud if the request may leave the device and the device is online; otherwise `none`. Return `{ path, download }`.
2. **`downloadPlan`**: plan the rest of a download of `total` bytes in chunks of `chunk` bytes, given the byte ranges already stored (half-open, possibly unsorted, overlapping or past the end). A chunk counts as stored only if the stored ranges cover all of it. Return the missing chunks merged into ascending ranges, the HTTP `Range` header for each (`bytes=start-end`, with an inclusive end) and the total bytes; throw a `RangeError` if the bytes exceed `freeBytes` or the chunk size is not positive.

```bash
npx vitest run --config vitest.challenges.config.ts 112-models-in-the-browser
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-22/112-models-in-the-browser).

## Go further

- [Chapter 39](../../part-11/39-webgpu-hello-compute/) (WebGPU hello compute): the GPU API these models run on
- [Chapter 83](../../part-18/83-adaptive-loading-and-device-tiers/) (adaptive loading and device tiers): choosing what to load per device
- [Chapter 27](../../part-06/27-web-workers/) (web workers): keeping inference off the main thread
- [Chapter 111](../111-the-model-gateway/) (the model gateway): the cloud path every on-device feature still needs
