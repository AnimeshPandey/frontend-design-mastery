# 36 · iframe Isolation

> Level: L4 · Part 10 · Builds on: 22, 24

> Sandbox + postMessage origin check.

## The problem

Embedding third-party or separately owned UI in an iframe isolates its DOM, styles and JavaScript from the host, which is why payment forms, ads and widgets live there. Isolation only holds if you configure it. An iframe without the sandbox attribute runs with full script powers, and a page that trusts any postMessage it receives can be steered by any other window that knows how to send one.

## How it works

![Diagram](../assets/36-iframe-isolation.svg)

`createIframeModel()` holds the iframe's `sandbox` tokens and answers `runScript()` with whether a script would run and why: with no tokens scripts are blocked, and `allow-scripts` lets them run. `postMessage(msg, { checkOrigin, allowedOrigin })` accepts or rejects a message by comparing its `origin`, and the model counts `accepted`, `rejected` and `spoofAccepted`. In the demo an empty sandbox blocks scripts, ten messages with no origin check accept 5 spoofs, and the same ten with a check accept 5 genuine messages and reject the 5 spoofs.

## The code

- [`createIframeModel`](iframe-isolation.ts)

## Run it

```bash
npx tsx 36-iframe-isolation/demo.ts
npx vitest run 36-iframe-isolation
```

<!-- demo-output:start -->
```text
SIMULATION: sandbox scripts + postMessage origin checks
[1/3] Sandbox
sandbox        script ran  reason                
-------------  ----------  ----------------------
(none)         false       sandbox-blocks-scripts
allow-scripts  true        allow-scripts         
[2/3] postMessage
checkOrigin  accepted  rejected  spoofAccepted
-----------  --------  --------  -------------
false        10        0         5            
true         5         5         0            
[3/3] What the numbers mean
  Sandbox without allow-scripts blocks sinks; origin checks drop spoofs.

RESULT: scripts blocked=true; spoofAccepted no-check=5 check=0.
        iframe isolation: sandbox + verify event.origin.
```
<!-- demo-output:end -->

## Trade-offs

Iframes give the strongest isolation available in the browser, including separate origins and optionally separate processes, but each one costs memory and load time, resizing needs a message bridge, and accessibility and focus cross a frame boundary awkwardly. JavaScript-level integration is lighter and shares state, but a bug or compromise in one team's code affects the whole page. Use frames for untrusted or independently deployed UI, and verify every message you receive.

**Model limits:** sandbox tokens that allow or block scripts and an origin check on messages; it omits the other sandbox tokens, Permissions Policy, credentialless iframes and validation of message payloads.

## How it's done in production

- MDN [`<iframe>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe): `sandbox`, `allow`, `loading` and `referrerpolicy`
- MDN [`Window.postMessage`](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage): origin checks and the target-origin argument
- MDN [State partitioning](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/State_Partitioning): why embedded cookies and storage behave differently now
- WHATWG HTML [iframe sandbox](https://html.spec.whatwg.org/multipage/iframe-embed-object.html#attr-iframe-sandbox): the normative list of sandbox flags

## Interview angle

1. When do you choose an iframe over JavaScript-level integration? *Hint:* Use an iframe for untrusted or independently deployed UI that needs hard isolation, and share code directly when teams trust each other. *Follow-up:* What does isolation cost you in performance?
2. How do you handle iframe resizing and its performance cost? *Hint:* Have the frame post its height to the host, verify the origin, and cap the number of frames since each one costs memory and load time. *Follow-up:* How do you avoid a layout shift on load?
3. How do you keep content accessible across frames? *Hint:* Give each frame a title, manage focus on entry and exit, and avoid trapping keyboard users inside an embedded document. *Follow-up:* How do you name frames for screen readers?
4. What does cookie partitioning change for embedded content? *Hint:* Embedded storage, and cookies set with the `Partitioned` attribute, are keyed by the top-level site, and Safari and Firefox block or partition other third-party cookies, so an embedded session no longer carries across sites. *Follow-up:* How does the Storage Access API fit in?
5. Which sandbox tokens matter, and which combinations are dangerous? *Hint:* allow-scripts enables script and allow-same-origin keeps the real origin, and together on untrusted content they let it lift its own sandbox. *Follow-up:* Which token would you add for a payment frame?
6. How do you establish postMessage provenance? *Hint:* Check event.origin against an allowlist and validate the message shape, as the demo's 5 rejected spoofs show. *Follow-up:* Why not use a wildcard target origin?
7. How do CSP frame-ancestors and frame-src protect you? *Hint:* frame-ancestors controls who may embed you and frame-src controls what you may embed, so clickjacking and unwanted embeds are blocked. *Follow-up:* How would you report violations?
8. How do payment iframes isolate card data? *Hint:* The card fields live in a provider-origin frame, so the host page never sees the card number, which narrows your compliance scope. *Follow-up:* What can the host page still influence?

## Red flags

- Embedding third-party content in an iframe with no sandbox attribute
- Combining allow-scripts and allow-same-origin on content you do not control, which lets it remove its own sandbox
- Handling postMessage without checking event.origin and the message shape
- Posting messages to a wildcard target origin when the data is sensitive
- Ignoring keyboard focus and accessible names for embedded frames

## Challenges

1. **`createResizeBridge`**: accept height messages only from `allowedOrigin`, so `height()` ignores spoofed ones.
2. **`iframeCost`**: a cost model in which memory grows with the number of frames.

```bash
npx vitest run --config vitest.challenges.config.ts 36-iframe-isolation
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/36-iframe-isolation).

## Go further

- [Chapter 22](../22-xss-safe-html/) (XSS and safe HTML): the sinks isolation is protecting
- [Chapter 24](../24-csp-and-trusted-types/) (CSP and Trusted Types): frame-ancestors and frame-src
- [Chapter 37](../37-module-federation-tradeoffs/) (module federation tradeoffs): the lighter alternative and its cost
- [Chapter 23](../23-tokens-and-storage/) (tokens and storage): what cookie partitioning does to embedded sessions
- [Chapter 130](../130-clickjacking-and-ui-redressing/) (clickjacking and UI redressing) and [chapter 132](../132-hosting-untrusted-content/) (hosting untrusted content): the attacks frames still allow
