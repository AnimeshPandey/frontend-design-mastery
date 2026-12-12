# Glossary

Each term has a short definition and links to the chapters that teach it. Run the chapter's demo for the numbers.

## A

- **A2A (Agent2Agent)**: A protocol for one agent to call another. Each agent publishes an Agent Card at `/.well-known/agent-card.json` describing its skills and endpoint, and tasks and messages travel as JSON-RPC over HTTP, streamed with SSE. It sits beside MCP, which connects agents to tools, and AG-UI, which connects them to users. ([93](93-agent-protocol-landscape/))
- **A/A test**: An experiment in which both arms get the same experience. Any significant difference it reports is a false positive, so running one checks the bucketing, the metric pipeline and the statistics before a real test depends on them. ([51](51-experimentation-and-metrics/))
- **AbortController**: The browser object that cancels a `fetch` (or any API that accepts its `signal`). Aborting a read is safe and saves bandwidth; an aborted write may already have reached the server, so writes need idempotency keys instead. ([08](08-abort-races-and-stale/), [13](13-typeahead/))
- **abuse case**: A scenario written from the attacker's side, such as "a refunded order is resold", walked through one flow at a time in a threat model. It finds logic flaws that checklists and data-flow diagrams miss. ([136](136-threat-modeling-a-frontend/))
- **Accessibility Conformance Report**: A document, often built on the VPAT template, that says criterion by criterion how a product meets WCAG or EN 301 549. Buyers rely on it in procurement; it stays true only when generated from test evidence each release. ([126](126-accessibility-compliance-at-scale/))
- **adaptive bitrate (ABR)**: Choosing the next video segment's quality from measured throughput, buffer level or both. Throughput rules react fast but oscillate; buffer rules are steadier but slow to start, so players add hysteresis before switching. ([60](60-adaptive-bitrate-and-media-pipeline/))
- **affected-only build**: Building and testing only the packages a change can reach through the dependency graph. It turns a 60-package rebuild into a handful, and a cache keyed on inputs cuts it further. ([65](65-monorepo-and-build-caching/))
- **AG-UI**: An open event protocol between an agent and a user-facing app: runs, steps, text messages, tool calls, state, activity, reasoning and subagents as a stream of typed events, usually over SSE. A client that loses the stream starts a new run and receives a messages and state snapshot instead of replaying old events. ([88](88-ag-ui-event-protocol/), [89](89-tool-calls-and-human-in-the-loop/), [91](91-shared-agent-state/), [94](94-agent-observability-and-cost/))
- **AGENTS.md**: A Markdown file at the root of a repository, or of a package in a monorepo, that tells coding agents how to build, test and lint the code and which conventions to follow. The closest file to the edited code wins. Rules a tool can check belong in lint, not only here. ([119](119-codebases-agents-can-change/))
- **Apache Arrow**: A columnar format for tables: each column is one contiguous buffer, so a chart or query engine can read results without building an object per row. In the chapter model a million rows decoded in 22 ms as Arrow against 350 ms as JSON, in a tenth of the memory. ([102](102-dashboard-query-orchestration/))
- **aria-activedescendant**: An attribute on the focused element that names the id of the option the user is on. Focus stays in the input or listbox while screen readers announce the active option, which is how comboboxes keep typing and arrowing in one place. ([14](14-selection-and-focus/), [13](13-typeahead/))
- **at-least-once delivery**: A delivery guarantee where a message may arrive more than once but is never lost. Reconnects and retries produce duplicates, so the UI must apply events idempotently, usually by remembering event ids. ([28](28-realtime-transport/), [33](33-offline-sync-conflicts/))

## B

- **back/forward cache (bfcache)**: A browser cache that keeps a whole page in memory when you navigate away, so Back restores it instantly with its state. An `unload` listener or `Cache-Control: no-store` can make a page ineligible, turning a 10 ms restore into a full reload. ([80](80-prefetch-prerender-and-bfcache/), [19](19-memory-leaks/))
- **backend-for-frontend (BFF)**: A small server owned by the front-end team that shapes API data for one client and can hold its tokens. It cuts round trips and payload size and keeps secrets out of the browser, at the cost of another service to run. ([47](47-api-styles-and-bff/), [73](73-oauth-oidc-pkce-for-spas/))
- **barge-in**: Letting the user interrupt a voice agent by speaking. The client has to tell real speech from echo, coughs and backchannels, then stop playback, cancel the response and truncate the agent's history to the audio that was actually played. ([95](95-voice-and-realtime-agents/))
- **barrel file**: An `index.ts` that re-exports a package's modules. Importing one symbol through it can pull in every module unless the package declares `sideEffects: false` and the bundler can prove the rest unused. ([64](64-module-graph-and-tree-shaking/))
- **barycenter heuristic**: A way to reduce edge crossings in a layered graph drawing: sweep through the layers, ordering each node by the average position of its neighbours in the layer before. It is fast and good enough for editors; finding the fewest crossings exactly is NP-hard. ([103](103-node-graph-editors-and-workflow-builders/))
- **built-in AI APIs**: Browser APIs that run a model on the device, such as Chrome's Summarizer, Translator, Language Detector and Prompt APIs. Availability depends on the browser, the hardware and a large one-time model download, so a product needs a cloud path for everyone else. ([112](112-models-in-the-browser/))
- **burn rate**: How fast an error budget is being spent compared with the rate that would use exactly the budget over the SLO window. A burn rate of 14.4 over an hour spends 2% of a 30-day budget, which is a common paging threshold. ([56](56-slos-and-error-budgets/))

## C

- **C2PA content credentials**: A signed manifest attached to an image, video or document that records who made it, with what tool and what was done to it, bound to the exact bytes by a hash. Each transform must sign again or the chain breaks; a watermark can point a stripped copy back to its manifest. ([118](118-ai-disclosure-and-content-provenance/))
- **cache key normalisation**: Reducing a request to only the parts that change the response before caching it, for example dropping tracking parameters and sorting the rest. It raises the CDN hit rate; including a header that does not matter, such as `Vary: Cookie`, does the opposite. ([81](81-cdn-and-edge-architecture/), [06](06-http-cache-headers/))
- **cache validation**: Asking the server whether a stored response is still current with `If-None-Match` or `If-Modified-Since`. A `304 Not Modified` answer costs a round trip but no body. ([06](06-http-cache-headers/))
- **capability negotiation**: A client telling the server which features or field types it understands, so the server can send a fallback for the rest. It lets metadata change faster than clients update, without breaking screens or wiping data in old clients. ([98](98-metadata-driven-applications/), [93](93-agent-protocol-landscape/))
- **card testing**: Running many small charges with stolen card numbers to learn which ones still work, usually from rotating proxy addresses. Limits on card ranges and decline spikes catch it; per-IP limits mostly block honest buyers on shared addresses. ([142](142-fraud-signals-without-fingerprinting/))
- **cascade layers**: CSS `@layer` blocks that set precedence between groups of rules regardless of specificity or load order. Putting a component library in an earlier layer lets application overrides win without `!important`. ([70](70-css-architecture-at-scale/))
- **CHIPS (partitioned cookies)**: A cookie set with the `Partitioned` attribute (and `Secure`), stored in a separate jar for each top-level site, so an embedded widget can keep state without tracking people across sites. The partition key is the top-level site, scheme included. ([124](124-embeddable-widgets/))
- **circuit breaker**: A client-side switch that stops calling a failing dependency after repeated errors and tries again after a cool-down. It protects the dependency from retry storms and returns a fallback to the user quickly. ([53](53-client-resilience-patterns/))
- **Clear-Site-Data**: A response header that tells the browser to clear an origin's `"cache"`, `"cookies"`, `"storage"` (including service worker registrations) or `"*"`. Types must be quoted; cookies are cleared for the whole registered domain. Useful at sign-out and after a browser incident. ([135](135-browser-incident-response/))
- **CLS (Cumulative Layout Shift)**: A Core Web Vital that scores how much visible content moves unexpectedly. Each shift scores the share of the viewport that moved times the distance it moved; reserving space for images, ads and late content keeps it low. ([20](20-web-vitals/), [18](18-images-and-cls/))
- **co-change clustering**: Grouping modules by how often they change in the same pull request, read from version control. The clusters show where team boundaries would let most changes stay inside one team. ([86](86-team-topology-and-ownership/))
- **code splitting**: Splitting the JavaScript bundle so a route downloads only the code it needs, with the rest loaded on demand. It shrinks the entry bundle; preloading likely next routes hides the extra request. ([17](17-code-splitting/), [64](64-module-graph-and-tree-shaking/))
- **Cohen's kappa**: Agreement between two raters corrected for the agreement chance alone would give: κ = (p<sub>o</sub> − p<sub>e</sub>) / (1 − p<sub>e</sub>). A judge that always says "pass" when 85% of answers pass agrees 85% of the time and has a kappa of 0; in the chapter model a generic LLM judge agreed 84.8% with a kappa of 0.37. ([113](113-releasing-prompt-and-model-changes/))
- **combobox pattern**: An input with a popup list of suggestions that the keyboard can navigate. The ARIA pattern links them with `aria-controls`, `aria-expanded` and `aria-activedescendant` so assistive technology announces the options. ([13](13-typeahead/), [14](14-selection-and-focus/))
- **command pattern**: Representing each edit as an object that can apply itself and produce its inverse. An undo stack of commands makes undo and redo exact and lets small edits merge into one step. ([15](15-undo-redo/))
- **compatibility window**: How long old and new versions of the front end and API must keep working together during and after a deploy. It should last at least as long as the longest user session, or old tabs break. ([49](49-deployment-skew-and-versioning/))
- **compound components**: A component API built from cooperating parts, such as `Card.Header` and `Card.Body`, instead of one component with many optional props. It replaces a combinatorial set of props with composition. ([68](68-component-api-design/))
- **consistency token**: An opaque value returned by a write that later reads carry, so a replica answers only once it has caught up with that write. Permission services use it so that someone who just lost access never sees content added after the revocation. ([96](96-authorization-in-the-ui/))
- **context isolation**: An Electron setting that runs the preload script and the page in separate JavaScript worlds, so page scripts reach Node.js and Electron only through functions exposed with `contextBridge`. It helps only if those functions are narrow and their handlers validate arguments. ([104](104-desktop-shells-and-long-lived-clients/))
- **Conway's law**: The observation that a system's structure mirrors the communication structure of the organisation that builds it. Teams split by layer produce layer-shaped code; teams split by product area produce modules by product area. ([86](86-team-topology-and-ownership/))
- **cost of delay**: The value lost for each week an initiative is not done, used to rank work. Dividing it by size gives weighted shortest job first, which lets debt and features compete on one scale. ([85](85-tech-debt-and-roi/))
- **CRDT (conflict-free replicated data type)**: A data structure whose replicas can apply the same edits in any order and still converge to the same state. Sequence CRDTs give each character a stable id so concurrent inserts never collide. ([57](57-crdt-and-ot-basics/))
- **credential stuffing**: Trying email and password pairs leaked from other sites, each account once, through many proxy addresses, so per-account lockouts and per-IP limits rarely fire. Breach-list checks, step-up on new devices and passkeys are what stop it. ([133](133-account-takeover-and-abuse-defense/))
- **critical rendering path**: The work between receiving HTML and the first paint: parsing, building the CSSOM, running blocking scripts and laying out. Shortening it means fewer, smaller blocking resources and sooner discovery of the ones that matter. ([03](03-critical-rendering-path/))
- **cross-filtering**: Clicking a value in one chart to filter every other widget on a dashboard. The clicked widget keeps all its values and highlights the selection, and each click refreshes the others, so fast dashboards answer it from a local extract or a server cache. ([102](102-dashboard-query-orchestration/))
- **cross-origin isolation**: A page state, enabled by COOP `same-origin` plus a COEP of `require-corp` or `credentialless`, in which no other origin shares its process. It is required for `SharedArrayBuffer` and precise timers, and every embed must opt in. ([77](77-cross-origin-isolation/))
- **CSP (Content Security Policy)**: A response header that tells the browser which scripts, styles and connections a page may use. A strict policy with nonces or hashes blocks injected inline scripts even when an XSS bug exists. ([24](24-csp-and-trusted-types/), [22](22-xss-safe-html/))
- **cursor pagination**: Fetching the next page with an opaque cursor the server returned, instead of a page number. It stays correct when items are inserted while the user scrolls. ([12](12-infinite-scroll/))

## D

- **data residency**: A promise that a customer's personal data is stored and processed only in a chosen region. Frontends break it through browser telemetry, sign-in lookups and edge locations that decrypt traffic, not only through databases. ([127](127-data-residency-in-the-frontend/))
- **DBSC (Device Bound Session Credentials)**: A browser feature that binds a session to a key pair kept in hardware such as a TPM: the session cookie lives minutes and is refreshed only with a signature from that key, so a copied cookie stops working. In an origin trial since Chrome 135. ([131](131-session-theft-and-device-bound-sessions/))
- **debounce**: Delaying a function until calls have stopped for a quiet period, then running it once with the last arguments. It suits search-as-you-type; it is wrong for actions that must fire immediately, such as a payment. ([01](01-debounce-throttle/), [13](13-typeahead/))
- **defense in depth**: Layering independent controls so one failure does not become a breach: escaping output, CSP, Trusted Types, httpOnly cookies and server validation. Each layer assumes the others may fail. ([22](22-xss-safe-html/), [23](23-tokens-and-storage/), [24](24-csp-and-trusted-types/))
- **dependency cycle**: Modules that import each other directly or through a chain. Cycles make build order, testing and code splitting harder, and they spread: one cycle tends to pull in more modules over time. ([66](66-dependency-graph-health/))
- **deployment skew**: Users running an older front-end build against newer assets or APIs after a deploy. Deleting old chunks makes their next lazy import fail; keeping assets and polling for a new version avoids it. ([49](49-deployment-skew-and-versioning/))
- **derived state**: A value computed from other state instead of stored separately, such as a filtered list or a total. Storing it creates a second copy that can drift; memoised selectors compute it cheaply instead. ([42](42-state-taxonomy-and-ownership/))
- **DOM clobbering**: Injecting HTML elements whose `id` or `name` shadow global variables or document properties the app reads, such as `window.config`, so script-free markup changes what code does. Sanitizers must prefix or remove ids and names to prevent it. ([129](129-dom-xss-gadgets-and-sanitizers/))
- **double-clickjacking**: A clickjacking variant that needs no frame: a page asks for a double-click, swaps a window to the target on the first mousedown, and the second click lands on a real button such as OAuth consent. Gesture checks stop it; framing headers do not. ([130](130-clickjacking-and-ui-redressing/))
- **DPoP**: Demonstrating Proof of Possession (RFC 9449): the client signs a short proof for each request with its own key, and tokens are bound to that key's thumbprint, so a stolen token is useless without it. Server nonces stop proofs being pre-generated. ([131](131-session-theft-and-device-bound-sessions/))
- **durable execution**: Running a long task so each step's result is recorded in a journal and reused on replay after a crash or deploy, instead of redone. Code between steps must be deterministic, and changes to it are versioned while runs are in flight. ([110](110-background-agents-and-durable-runs/), [49](49-deployment-skew-and-versioning/))

## E

- **entitlements**: The features and limits a tenant's plan, trials and overrides give it. Fetched from the server and refreshed when the plan changes, they replace plan matrices bundled into the client, which drift from billing. ([97](97-multi-tenant-saas-frontends/))
- **entity store**: A cache that keeps each entity once, keyed by id, while lists hold only ids. Updating the entity updates every view that shows it. ([09](09-normalized-cache/))
- **error budget**: The amount of unreliability an SLO allows over its window, such as 0.1% of requests in 30 days. While budget remains, teams ship; when it runs out, reliability work comes first. ([56](56-slos-and-error-budgets/))
- **error fingerprinting**: Grouping error reports by a stable signature such as the normalised stack, instead of by message text. It turns thousands of reports with varying messages into the few real causes. ([52](52-frontend-observability/))
- **event loop**: The browser's scheduler: run one task to completion, drain the microtask queue, maybe render, then take the next task. Knowing the order explains why promises run before timers and why long tasks freeze the page. ([02](02-event-loop/))
- **expand and contract**: Changing an interface in two releases: first add the new form alongside the old (expand), then remove the old once nothing uses it (contract). It keeps old and new clients working during the change. ([49](49-deployment-skew-and-versioning/), [67](67-migration-strategies/))
- **externally_connectable**: A browser extension manifest key listing the web origins allowed to send messages to the extension. Messages from any other page never arrive, but a compromised script on a listed origin can still send them. ([137](137-browser-extensions/))

## F

- **feature flag**: A runtime switch that turns code on for some users without a deploy. Flags separate deploy from release and allow staged rollouts, at the cost of flag debt if they are not removed. ([50](50-feature-flags-and-rollouts/))
- **FedCM**: Federated Credential Management: a browser API that shows an identity provider's account chooser without third-party cookies or iframes, and tells the provider who the user is only after they pick an account. ([139](139-fedcm-and-federated-sign-in/))
- **Fetch Metadata**: Request headers such as `Sec-Fetch-Site`, `Sec-Fetch-Mode` and `Sec-Fetch-Dest` that tell the server where a request came from and how it will be used, so a resource isolation policy can refuse cross-site requests that real pages never make. ([128](128-xs-leaks-and-side-channels/))
- **fetchpriority**: An HTML attribute (`fetchpriority`) and `fetch()` option (`priority`) that hint a resource's priority to the browser: `high`, `low` or `auto`. Raising the LCP image's priority can bring it forward by seconds on a busy connection. ([82](82-http-transport-and-prioritization/), [03](03-critical-rendering-path/))
- **fitness function**: An automated check that a decision still holds, such as a bundle budget, a dependency rule or an SLO alert. It turns an architecture decision into something CI can enforce. ([84](84-decision-frameworks-and-adrs/), [66](66-dependency-graph-health/), [55](55-performance-regression-and-budgets/))
- **flaky test**: A test that both passes and fails on the same code. Google has reported about 1.5% of its test runs as flaky. An agent treats a red test as real, so flaky tests send it to fix code that was fine; quarantine helps only if a quarantined test that keeps failing still blocks. ([119](119-codebases-agents-can-change/), [54](54-testing-architecture/))
- **FLIP**: First, Last, Invert, Play: measure an element before and after a layout change, apply a transform that puts it back where it was, then animate the transform to zero. The layout change becomes a compositor-only animation. ([78](78-animation-pipeline/))
- **focus trap**: Keeping keyboard focus inside a modal dialog while it is open and restoring it to the opener when it closes. Without it, Tab moves behind the dialog and screen-reader users lose their place. ([21](21-accessible-patterns/))
- **forced synchronous layout**: A layout the browser must run immediately because script reads geometry, such as `offsetHeight`, after changing the DOM. Doing it in a loop is layout thrashing. ([04](04-layout-thrashing/))

## G

- **generative UI**: Interface an agent chooses at run time. Rendering it from a catalog of known components with schema-checked props keeps attacker code out; rendering HTML the agent wrote does not. ([90](90-generative-ui/))

## H

- **harvest now, decrypt later**: Recording encrypted traffic today to decrypt it once a large quantum computer exists. It threatens data that must stay secret past that date; hybrid post-quantum key agreement in TLS stops it. ([140](140-post-quantum-cryptography-for-web-apps/))
- **HTTP message signatures**: RFC 9421: signing chosen parts of an HTTP request, such as `@method`, `@authority` and `@path`, with a key the receiver can look up. Web Bot Auth uses them so a site can tell a declared agent from a scraper that copies its User-Agent. ([108](108-apps-that-agents-can-use/))
- **httpOnly cookie**: A cookie the browser sends with requests but hides from `document.cookie`. Session cookies marked httpOnly cannot be read by injected scripts, though an XSS can still make requests while the page is open. ([23](23-tokens-and-storage/), [73](73-oauth-oidc-pkce-for-spas/))
- **hydration**: Running the client-side framework over server-rendered HTML so it becomes interactive. It needs identical output on both sides and costs main-thread time that grows with the amount of hydrated UI. ([26](26-ssr-hydration/), [79](79-rsc-and-islands/))

## I

- **idempotency key**: A unique id sent with a write so the server can recognise and drop a duplicate. It makes retries and offline replays safe. ([08](08-abort-races-and-stale/), [33](33-offline-sync-conflicts/), [53](53-client-resilience-patterns/))
- **incremental recalculation**: Recomputing only the formulas downstream of a change, in an order where each comes after its inputs. Evaluating the same cells in the order they were found computes some from stale inputs, and volatile functions defeat it by recalculating after every edit. ([101](101-formula-engines-and-incremental-recalculation/))
- **indirect prompt injection**: Instructions hidden in content an agent reads, such as a web page or a document, that try to make it act for the attacker. The frontend defends at its sinks: which images load, which links open, and which tool arguments may come from untrusted text. ([92](92-agent-ui-security-and-evals/))
- **INP (Interaction to Next Paint)**: A Core Web Vital measuring the delay from a user interaction to the next frame, reported near the worst interactions of a visit. Long tasks that overlap input are the usual cause of poor INP. ([20](20-web-vitals/), [05](05-long-tasks-and-yield/))
- **Integrity-Policy**: A response header that makes the browser refuse scripts (or styles) loaded without Subresource Integrity metadata; `Integrity-Policy-Report-Only` reports instead of blocking. Together with SRI hashes it turns integrity from a habit into a rule. ([123](123-payment-pages-and-script-integrity/))
- **intersection observer**: A browser API that reports when an element enters or leaves the viewport or a container. It drives infinite scroll and lazy loading without scroll listeners. ([12](12-infinite-scroll/), [11](11-virtualized-list/))
- **islands architecture**: Serving mostly static HTML and hydrating only small interactive regions. It ships and runs far less JavaScript than hydrating the whole page. ([79](79-rsc-and-islands/))

## J

- **jitter buffer**: A playout queue that holds incoming audio or video packets briefly so uneven arrival does not become audible gaps. Its size trades smoothness for conversational delay, so adaptive buffers size it from recent delays. ([95](95-voice-and-realtime-agents/))

## K

- **key lease**: A key to a device's encrypted local data that the app must renew from the server every few days. A revoked user or a lost device loses the ability to read the data when the lease runs out, even if it never connects again. ([143](143-authorization-in-sync-engines/))

## L

- **latest-wins**: A rule that only the response to the newest request may update the UI. A generation counter or an aborted controller stops slower, older responses from painting over newer ones. ([08](08-abort-races-and-stale/), [13](13-typeahead/))
- **layout thrashing**: Alternating DOM writes and geometry reads so the browser lays out again on every read. Batching all reads before all writes reduces it to one layout. ([04](04-layout-thrashing/))
- **LCP (Largest Contentful Paint)**: A Core Web Vital measuring when the largest image or text block in the viewport is painted. It depends on server time, resource discovery, priority and render-blocking work. ([20](20-web-vitals/), [03](03-critical-rendering-path/), [82](82-http-transport-and-prioritization/))
- **live region**: An element with `aria-live` whose text changes are announced by screen readers. Polite regions wait for a pause; assertive ones interrupt. ([21](21-accessible-patterns/))
- **LLM-as-a-judge**: Using a model to grade another model's output against written criteria. It is cheap and fast but has to be checked against people's labels, reporting failures caught and passes kept separately, and re-checked when the criteria, the judge model or the product change. ([113](113-releasing-prompt-and-model-changes/), [92](92-agent-ui-security-and-evals/))
- **long task**: Main-thread work longer than 50 ms. Input and rendering wait until it finishes, so long tasks are the main cause of sluggish interactions. ([05](05-long-tasks-and-yield/), [20](20-web-vitals/))

## M

- **mandate (agent payments)**: A signed statement of what a person allowed an agent to buy: an open mandate sets limits (merchant, category, budget, expiry), and a closed mandate binds one finalized checkout. The processor checks it and accepts it once, which is what stops double charges and purchases outside the limits. ([114](114-agent-payments-and-mandates/))
- **MCP Apps**: An MCP extension that lets a tool return an HTML view, which the host renders in a sandboxed iframe on a separate origin and talks to with JSON-RPC over `postMessage`. Views in one conversation can share an origin, so the host checks each message's source window and contract, not just its origin. ([93](93-agent-protocol-landscape/))
- **MCP (Model Context Protocol)**: A protocol connecting an agent to tools, resources and prompts over JSON-RPC. Each request names its protocol version, a server answers an unsupported version with the versions it supports, and optional features are negotiated as extensions. ([93](93-agent-protocol-landscape/))
- **microtask**: A job queued by a resolved promise or `queueMicrotask`. The queue drains completely after each task, before rendering, so an endless microtask chain blocks the page. ([02](02-event-loop/))
- **MLS (Messaging Layer Security)**: RFC 9420, a protocol for end-to-end encrypted groups. Members are leaves of a ratchet tree, so adding or removing someone costs about log2 of the group size in encryptions, and regular key updates give post-compromise security. ([125](125-end-to-end-encryption-in-web-apps/))
- **model gateway**: A service every model call goes through: per-tenant limits, fallbacks across providers, caching, logging and cost accounting, with provider keys kept off clients. It sits on every request path, so it must stream without buffering. ([111](111-the-model-gateway/))
- **multi-window alerting**: Alerting only when the burn rate is high over both a long and a short window. The long window shows the problem is significant; the short one makes the alert clear soon after it is fixed. ([56](56-slos-and-error-budgets/))

## N

- **normalized cache**: A client cache that stores each entity once and lets lists refer to ids. It avoids copies that disagree after an update. ([09](09-normalized-cache/), [46](46-query-cache-and-invalidation/))

## O

- **one-way door**: A decision that is expensive or impossible to reverse, such as a framework or a public API. It deserves more evidence and review than a two-way door, which can be undone cheaply. ([84](84-decision-frameworks-and-adrs/))
- **opaque origin**: The origin a sandboxed iframe gets without `allow-same-origin`. It serializes as `"null"`, has no access to the embedding site's cookies or storage, and cannot script its parent, which is why generated or untrusted code runs there. ([117](117-running-generated-code-safely/), [36](36-iframe-isolation/))
- **operational transformation (OT)**: A collaboration technique that rewrites each incoming edit against edits it has not seen, usually through a central server that orders them. It keeps documents in sync without per-character ids. ([57](57-crdt-and-ot-basics/))
- **optimistic UI**: Showing the result of an action before the server confirms it, then rolling back if it fails. It makes the app feel instant but needs a rollback path and conflict handling. ([10](10-optimistic-ui/))
- **origin shield**: An extra CDN cache layer between the edge and the origin, so many edges share one fetch. It cuts origin requests when edge caches miss. ([81](81-cdn-and-edge-architecture/))
- **overscan**: Rendering a few rows or cells beyond the visible area of a virtualised list. It hides blank space during fast scrolling at the cost of a little extra work. ([11](11-virtualized-list/), [38](38-canvas-virtual-grid/))

## P

- **paired evaluation**: Comparing two versions of a prompt or model on the same examples. Only the examples whose result flipped carry information, so the interval around the difference is much narrower than comparing two separate pass rates. ([113](113-releasing-prompt-and-model-changes/), [51](51-experimentation-and-metrics/))
- **passkey**: A WebAuthn credential stored by the user's device or password manager and bound to one site. The browser refuses to use it on a look-alike domain, so it resists phishing that defeats passwords and one-time codes. ([75](75-webauthn-and-passkeys/))
- **performance budget**: A limit on a metric such as route JavaScript size or LCP, checked in CI. Lab measurements are noisy, so budgets compare medians of repeated runs. ([55](55-performance-regression-and-budgets/), [17](17-code-splitting/))
- **PKCE (Proof Key for Code Exchange)**: An OAuth extension where the client sends a hash of a secret with the authorisation request and the secret itself when redeeming the code. An intercepted code is useless without the secret. ([73](73-oauth-oidc-pkce-for-spas/))
- **platform team**: A team that provides shared capabilities, such as the design system, build tooling and HTTP client, as a service to product teams. It works best when others consume its work as versioned releases instead of editing it in place. ([86](86-team-topology-and-ownership/), [65](65-monorepo-and-build-caching/))
- **preflight request**: An `OPTIONS` request the browser sends before a cross-origin request that is not "simple", asking whether the method and headers are allowed. `Access-Control-Max-Age` lets the browser cache the answer. ([72](72-cors-and-preflight/))
- **prerender**: Loading and rendering a likely next page in the background, for example with speculation rules, so navigation is instant. It costs bandwidth and CPU for pages the user may never open. ([80](80-prefetch-prerender-and-bfcache/))
- **Private State Tokens**: A browser API where an issuer vouches for a browser after it shows it is trustworthy, and other sites redeem the token to check that vouching without learning who the user is. ([142](142-fraud-signals-without-fingerprinting/))
- **prompt caching**: Reusing a provider's work for a prompt prefix that is identical across requests, billed at a fraction of the input price. Anything that changes early in the prompt, such as a timestamp or reordered tools, invalidates everything after it. ([105](105-context-engineering-and-prompt-caching/))
- **property test**: A test that checks an invariant over many generated inputs instead of a few examples. Every chapter here has one, seeded so failures reproduce. (every chapter)

## R

- **rebasing (pending edits)**: Reapplying a client's unconfirmed operations on top of the newest server state whenever the server sends changes. People see their own edits at once and never see them vanish, while the server stays authoritative. ([99](99-sync-engines-and-client-databases/))
- **relationship-based access control (ReBAC)**: Permissions computed from relationships between users, groups and objects, such as being an editor of a folder that contains a document. It expresses sharing and nesting that role tables cannot, and Google's Zanzibar showed how to answer such checks at scale. ([96](96-authorization-in-the-ui/))
- **render-blocking**: A resource the browser must finish before it paints, such as a stylesheet in the head or a synchronous script. Fewer and smaller blocking resources mean an earlier first paint. ([03](03-critical-rendering-path/))
- **report-only (CSP)**: The `Content-Security-Policy-Report-Only` header: the browser reports what a policy would block without blocking anything, so a policy can be tested on real traffic before it is enforced. ([141](141-security-headers-as-code/))
- **request collapsing**: Merging simultaneous requests for the same resource into one upstream request. CDNs do it at the edge, and query caches do it in the browser with in-flight deduplication. ([81](81-cdn-and-edge-architecture/), [46](46-query-cache-and-invalidation/))
- **request waterfall**: A chain of requests where each starts only after the previous finishes. Starting independent requests together and expressing real dependencies as a graph cuts total time to the longest path. ([07](07-request-waterfalls/))
- **retry budget**: A cap on retries as a share of normal traffic. It lets clients recover from occasional failures without multiplying load during an outage. ([53](53-client-resilience-patterns/))
- **roving tabindex**: A keyboard pattern where only one item in a group has `tabindex=0` and arrow keys move it. The group is one Tab stop, and the arrow keys move within it. ([14](14-selection-and-focus/))

## S

- **SameSite**: A cookie attribute that controls whether the cookie is sent on cross-site requests: `Strict`, `Lax` or `None`. `Lax` blocks most cross-site request forgery while keeping top-level navigation working. ([23](23-tokens-and-storage/), [72](72-cors-and-preflight/))
- **sample ratio mismatch**: When the share of users in each experiment arm differs from the intended split by more than chance allows. It signals a bucketing or logging bug, and the results should not be trusted. ([51](51-experimentation-and-metrics/))
- **SCIM**: System for Cross-domain Identity Management (RFCs 7643 and 7644): the protocol identity providers use to create, update and deactivate accounts in an app. Deactivation sets `active` to false; it only removes access if the app also revokes sessions, tokens and grants. ([120](120-sso-scim-and-deprovisioning/))
- **server components**: Components that render only on the server and send their output, not their code, to the browser. Interactive parts become client components, and the props crossing that boundary must be serialisable. ([79](79-rsc-and-islands/))
- **service level objective (SLO)**: A target for how often a user journey succeeds, such as 99.9% of checkouts in 30 days. It defines the error budget and drives alerting. ([56](56-slos-and-error-budgets/))
- **signal**: A reactive value that records which computations read it and notifies only those when it changes. Updating one leaf reruns one effect instead of re-rendering a whole tree. ([43](43-reactivity-models/))
- **speculation rules**: A JSON script that tells the browser which links to prefetch or prerender and how eagerly. It moves speculative loading from custom scripts into the browser. ([80](80-prefetch-prerender-and-bfcache/))
- **SSE (server-sent events)**: A one-way stream of text events from server to browser over HTTP, read with `EventSource`. It reconnects automatically and sends `Last-Event-ID` so the server can replay missed events. ([28](28-realtime-transport/))
- **stale-while-revalidate**: Serving a cached response that has expired while fetching a fresh one in the background. Users get a fast answer; the next one is fresh. ([06](06-http-cache-headers/), [32](32-service-worker-cache/), [81](81-cdn-and-edge-architecture/))
- **statechart**: A state machine extended with nested states, parallel regions, history and delayed transitions. It makes impossible UI states unrepresentable and documents the flow. ([44](44-state-machines-and-statecharts/))
- **strangler fig migration**: Replacing a system piece by piece, routing each migrated part to the new system while the rest stays on the old one. Value ships early and a regression affects one route, not everything. ([67](67-migration-strategies/))
- **stream-aligned team**: A team that owns a product area end to end, across components, state, pages and API clients. Most changes need only that team. ([86](86-team-topology-and-ownership/))
- **structured clone**: The algorithm that copies data between workers, windows and storage. It handles most built-in types but not functions or DOM nodes, and its cost grows with the data. ([27](27-web-workers/))
- **subresource integrity (SRI)**: An `integrity` attribute with a hash of the expected file on a script or stylesheet. The browser refuses a file that does not match, so a compromised CDN cannot run altered code. ([74](74-supply-chain-and-third-party-scripts/))
- **surrogate key**: A tag a CDN stores with cached objects so a purge can remove exactly the objects that depend on one piece of content. It avoids purging the whole cache after an edit. ([81](81-cdn-and-edge-architecture/))
- **sync engine**: A client layer that keeps a local database in step with the server through a change log, sends edits as operations and renders every view from local data. Views open instantly and work offline, and the client becomes part of a distributed system. ([99](99-sync-engines-and-client-databases/))

## T

- **tag invalidation**: Labelling cached queries with tags, such as `order:42`, and having each mutation name the tags it affects. Only matching queries refetch. ([46](46-query-cache-and-invalidation/))
- **three-way merge**: Merging two edited versions using the version both started from, so changes on each side are kept and only overlapping changes conflict. AI editors use the version the model read as the base when people keep typing while it writes. ([107](107-reviewing-ai-edits/), [57](57-crdt-and-ot-basics/))
- **throttle**: Running a function at most once per interval during a burst of calls, optionally on the leading and trailing edges. It suits scroll and resize handlers that need regular updates. ([01](01-debounce-throttle/))
- **token bucket**: A limiter that refills at a fixed rate up to a size and lets a request through while enough tokens remain. Buckets per tenant, sized in model tokens rather than requests, stop one tenant from using everyone's provider quota. ([111](111-the-model-gateway/))
- **token exchange**: RFC 8693: trading one token for another with a different audience, narrower scope or shorter life, recording the acting party in an `act` claim. Agents use it to act for a person without holding the person's own token. ([109](109-delegated-authority-for-agents/))
- **token usage accounting**: AG-UI's rule for reporting model usage: input and output tokens are totals, and cached, cache-write and reasoning tokens are parts of them, never additions. Translating each provider's report into it lets cost be summed across providers and priced by part. ([94](94-agent-observability-and-cost/))
- **tool call (agent)**: A model's request to run a named function with JSON arguments, streamed in pieces. The client must not act until the arguments are complete, and asks a person before irreversible calls. ([89](89-tool-calls-and-human-in-the-loop/))
- **transferable**: An object such as an `ArrayBuffer` whose ownership moves to a worker instead of being copied. The transfer is nearly free, but the sender can no longer use the object. ([27](27-web-workers/))
- **tree shaking**: Removing exports a bundle never uses. It only works when the bundler can prove that skipping a module has no side effects. ([64](64-module-graph-and-tree-shaking/))
- **trusted publishing**: Publishing a package from CI with a short-lived OIDC credential that the registry trusts for one repository and workflow, so there is no long-lived token to steal. npm generates provenance automatically with it and lets packages disallow tokens. ([134](134-package-publishing-and-build-provenance/))
- **Trusted Types**: A browser API that makes DOM sinks like `innerHTML` reject plain strings and accept only values created by a named policy. Every HTML injection point then goes through reviewed code. ([24](24-csp-and-trusted-types/), [22](22-xss-safe-html/))

## V

- **virtualization**: Rendering only the rows or cells in and near the viewport, with spacers keeping the scrollbar correct. A 100,000-row list mounts a few dozen rows. ([11](11-virtualized-list/), [38](38-canvas-virtual-grid/))

## W

- **Web Bot Auth**: An IETF draft for agents and crawlers to sign their HTTP requests with HTTP Message Signatures, naming their operator in a `Signature-Agent` header and publishing keys in a well-known directory. A valid signature proves which operator sent a request, not whether it should be allowed. ([115](115-recognizing-agent-traffic/))
- **Web Locks**: A browser API that grants a named lock to one context at a time across an origin's tabs and workers, queueing other requests. The tab holding it can act as the leader for the others, and `steal` takes it from a frozen holder. ([100](100-cross-tab-coordination/))
- **Web Worker**: A background thread for JavaScript with no DOM access. Heavy computation moves off the main thread, at the cost of copying or transferring data through messages. ([27](27-web-workers/), [05](05-long-tasks-and-yield/))
- **WebSocket**: A bidirectional, long-lived connection between browser and server. It needs its own reconnect, backoff and replay logic, which SSE provides built in for one-way streams. ([28](28-realtime-transport/))
- **weighted decision matrix**: Scoring options against weighted criteria and summing. Its real value is showing how much a weight must change before the winner changes. ([84](84-decision-frameworks-and-adrs/))

## X

- **XS-Leaks**: Cross-site leaks: ways a page on another site learns something about a signed-in user from observable side effects of their requests, such as error events, frame counts, timing or redirects. Fetch Metadata, COOP, framing protections and uniform responses close them. ([128](128-xs-leaks-and-side-channels/))

## Y

- **yield**: Pausing long work so the browser can handle input and render, then continuing, for example with `scheduler.yield()` or a zero-delay task. Chunked work with yields keeps the longest uninterrupted task short. ([05](05-long-tasks-and-yield/))
