# Browser labs (Playwright)

Labs check, in real browsers, the claims a chapter makes that depend on the browser rather than on the model. Each runs on **Chromium, Firefox and WebKit**. Modelled `demo.ts` files remain the source of truth; labs never block chapter CI (`continue-on-error` on GitHub Actions).

```bash
npm install
npx playwright install chromium firefox webkit
npm run labs
npm run labs -- --project=webkit
npm run labs:results   # run all labs and write labs/results.json
```

Each release commits `labs/results.json`: the date, the Playwright version, and each check's result per engine. [The Casebook](https://frontendcasebook.com/book/labs/) shows it as a table.

| Chapter | What the lab checks | Engines |
|---|---|---|
| 04 | The layout-thrash fixture mounts 200 nodes | all three |
| 18 | An image with width and height reserves its box before it loads | all three |
| 20 | Performance marks are recorded and the click handler runs | all three |
| 24 | A CSP meta tag blocks an inline script without a nonce | all three |
| 32 | The service worker capability probe runs | all three |
| 69 | Shadow roots scope styles and `querySelector`; only composed events leave the root, retargeted to the host | all three |
| 72 | CORS: no header blocks, an exact origin passes, custom headers need an allowing preflight, `*` fails with credentials | all three |
| 77 | COOP + COEP `require-corp` make the page cross-origin isolated and block cross-origin images without CORP | all three |
| 82 | `fetchpriority` is reflected on images, scripts and preload links, and invalid values fall back to `auto` | all three |
| 83 | `navigator.deviceMemory` and `navigator.connection` exist only in Chromium, even in a secure context | differs by design |
| 87 | EventSource parses comments, multi-line data and named events and reconnects with `Last-Event-ID`; a streamed fetch delivers events before the response ends with lines split across chunks; aborting rejects the reader and closes the connection | all three |
| 93 | Two views on one sandbox origin both pass an origin check; only a source-window check tells them apart; the contract check rejects a `javascript:` link; a `sandbox="allow-scripts"` iframe posts with origin `null` | all three |
| 99 | IndexedDB: a read started during a 20,000-row write waits and sees all of it; between batches of 500 a read gets in and sees 500; an aborted batch writes nothing | all three |
| 100 | Web Locks: one holder across tabs with the next request queued; `steal` rejects the old holder with `AbortError`; closing the holder's tab releases the lock. BroadcastChannel reaches other tabs and other channel objects, never the sending object | all three |
| 108 | An icon button without a label has no accessible name in the tree an agent reads, while a labelled one does; a report of which engines expose `window.toolManager`, `document.modelContext`, `navigator.modelContext` and the built-in AI APIs (no assertions on the report) | all three; the report differs by design |
| 111 | A gzip proxy built on `node:http` holds back a stream of 20 events until it ends; flushing after each event, or passing a `Cache-Control: no-transform` response through untouched, delivers the first event after about 100 ms | all three |

Fixtures live in `labs/fixtures/`. Specs are `*.lab.spec.ts` next to the chapter. Labs 72, 77, 83, 87, 93, 99, 100, 108 and 111 start their own `node:http` servers on random ports, so headers go through each engine's real network stack.
