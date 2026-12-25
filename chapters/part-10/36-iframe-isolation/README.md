# 36 · iframe Isolation

> Level: L4 · Part 10 · Builds on: 22, 24

> Sandbox + postMessage origin check.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/36-iframe-isolation/). Bug cases on this topic: [Sandboxing Untrusted Tool Output](https://frontendcasebook.com/sandboxed-tool-iframe/), [Third-Party AI Widgets and Data Boundaries](https://frontendcasebook.com/ai-widget-third-party-dpa/), [postMessage: Always Check origin](https://frontendcasebook.com/postmessage-origin-check/).
<!-- casebook:end -->

## The problem

Embedding third-party or separately owned UI in an iframe gives it a document of its own, which isolates its DOM and styles from the host and, when it comes from another origin, its JavaScript too; that is why payment forms, ads and widgets live there. Isolation only holds if you configure it. An iframe without the sandbox attribute runs with full script powers, and a page that trusts any postMessage it receives can be steered by any other window that knows how to send one.

## How it works

![Diagram: iframe, then sandbox, then postMessage](diagram.svg)

`createIframeModel()` holds the iframe's `sandbox` tokens and answers `runScript()` with whether a script would run and why: with no tokens scripts are blocked, and `allow-scripts` lets them run. `postMessage(msg, { checkOrigin, allowedOrigin })` accepts or rejects a message by comparing its `origin`, and the model counts `accepted`, `rejected` and `spoofAccepted`. In the demo an empty sandbox blocks scripts, ten messages with no origin check accept 5 spoofs, and the same ten with a check accept 5 genuine messages and reject the 5 spoofs.

The third comparison embeds a third-party chat widget six ways and asks what hostile code inside it could do: run script, navigate the top page, open popups, submit forms, show dialogs, and read or change the app's own page and storage. The widget needs script, its own storage and a popup for signing in. Served from the app's own origin it could do all 6, and adding `sandbox="allow-scripts allow-same-origin"` changed nothing: script that shares the app's origin can reach the parent page, delete its own `sandbox` attribute and reload itself. Served from a separate origin with no sandbox it could do 5 of 6, everything but reading the app; Chrome, Safari and Firefox also stop a cross-origin frame from navigating the top page until the user has interacted with that frame. From a separate origin with `allow-scripts allow-same-origin allow-popups` it could only run script and open popups, and the widget still worked. `allow-scripts` alone cut it to 1, but the frame then has an opaque origin with no storage of its own and no popups, so the widget broke; an empty sandbox blocked everything.

## The code

- [`createIframeModel`](iframe-isolation.ts)

## Run it

```bash
npx tsx chapters/part-10/36-iframe-isolation/demo.ts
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
[3/3] A third-party chat widget, six ways to embed it: what hostile widget code can do
origin and sandbox                                             attacks possible (of 6)  sandbox removable  widget works (script, own storage, login popup)
-------------------------------------------------------------  -----------------------  -----------------  -----------------------------------------------
app's own origin, no sandbox                                   6                        no                 yes
app's own origin, allow-scripts allow-same-origin              6                        yes                yes
separate origin, no sandbox                                    5                        no                 yes
separate origin, allow-scripts allow-same-origin allow-popups  2                        no                 yes
allow-scripts only                                             1                        no                 no
sandbox with no tokens                                         0                        no                 no

RESULT: scripts blocked=true; spoofAccepted no-check=5 check=0.
        iframe isolation: sandbox + verify event.origin.
        attacks: own origin 6 with or without sandbox (6); separate origin 5, sandboxed 2 with the widget working; allow-scripts alone 1 but the widget breaks.
```
<!-- demo-output:end -->

## Trade-offs

Iframes give the strongest isolation available in the browser, including separate origins and, in Chrome and Firefox on desktop, a separate process for a cross-site frame, but each one costs memory and load time, resizing needs a message bridge (only Chromium browsers, since Chrome 154, let an embed opt in to CSS `frame-sizing` instead), and accessibility and focus cross a frame boundary awkwardly. JavaScript-level integration is lighter and shares state, but a bug or compromise in one team's code affects the whole page. Use frames for untrusted or independently deployed UI, and verify every message you receive.

The origin does the isolating and the sandbox trims what is left. Serve untrusted content from an origin of its own, ideally a separate site such as a dedicated user-content domain, since a subdomain is another origin but the same site; then grant only the tokens the embed needs, and never `allow-scripts` with `allow-same-origin` on content from the app's origin.

**Model limits:** sandbox tokens that allow or block scripts and an origin check on messages; it omits Permissions Policy, credentialless iframes and validation of message payloads. The embedding comparison treats each capability as on or off, ignores popup blockers and the user activation browsers require for some actions, and does not model `allow-top-navigation-by-user-activation` or that a popup inherits the frame's sandbox unless `allow-popups-to-escape-sandbox` is set.

## How it's done in production

- MDN [`<iframe>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe): `sandbox`, `allow`, `loading` and `referrerpolicy`
- MDN [`Window.postMessage`](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage): origin checks and the target-origin argument
- MDN [State partitioning](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/State_Partitioning): how Firefox keys embedded cookies and storage by the top-level site
- WHATWG HTML [iframe sandbox](https://html.spec.whatwg.org/multipage/iframe-embed-object.html#attr-iframe-sandbox): the normative list of sandbox keywords and what each lifts

## Interview angle

1. When do you choose an iframe over JavaScript-level integration? *Hint:* For untrusted or independently deployed UI that needs hard isolation; served from its own origin and sandboxed, a hostile widget could do 2 of 6 things instead of 6. *Follow-up:* What does that isolation cost in performance (challenge 2)?
2. Why is `allow-scripts allow-same-origin` dangerous on same-origin content? *Hint:* The frame's script shares the app's origin, so it can reach the parent and remove its own sandbox: all 6 attacks stayed possible. *Follow-up:* What changes if the content comes from another origin?
3. What does a separate origin give you that a sandbox alone does not? *Hint:* Even with no sandbox, a separate origin kept the widget out of the app's page and storage (5 of 6, not 6). *Follow-up:* Why is a subdomain weaker than a separate site?
4. Why not sandbox everything with `allow-scripts` only? *Hint:* The frame gets an opaque origin with no storage of its own and no popups, so the chat widget broke. *Follow-up:* Which embeds work fine with an opaque origin?
5. How do you establish `postMessage` provenance? *Hint:* Check `event.origin` against an allowlist and validate the message shape: the check rejected all 5 spoofs. *Follow-up:* Why not use a wildcard target origin?
6. How do CSP `frame-ancestors` and `frame-src` protect you? *Hint:* `frame-ancestors` controls who may embed you and `frame-src` what you may embed, which blocks clickjacking and unwanted embeds. *Follow-up:* How would you report violations?
7. How do you handle iframe resizing without layout shift? *Hint:* Reserve space, have the frame post its height and verify the sender's origin before applying it (challenge 1 builds the bridge). *Follow-up:* What if the frame posts a height of a million pixels?
8. What does cookie partitioning change for embedded content? *Hint:* Embedded storage and `Partitioned` cookies are keyed by the top-level site, so a session kept there does not carry across sites; Chrome still sends unpartitioned third-party cookies by default. *Follow-up:* How does the Storage Access API fit in?

## Red flags

- Embedding third-party content in an iframe with no sandbox attribute
- Combining allow-scripts and allow-same-origin on untrusted content served from your own origin, which lets it remove its own sandbox
- Handling postMessage without checking event.origin and the message shape
- Posting messages to a wildcard target origin when the data is sensitive
- Ignoring keyboard focus and accessible names for embedded frames

## Challenges

1. **`createResizeBridge`**: accept height messages only from `allowedOrigin`, so `height()` ignores spoofed ones.
2. **`iframeCost`**: a cost model in which memory grows with the number of frames.

```bash
npx vitest run --config vitest.challenges.config.ts 36-iframe-isolation
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-10/36-iframe-isolation).

## Go further

- [Chapter 22](../../part-05/22-xss-safe-html/) (XSS and safe HTML): the sinks isolation is protecting
- [Chapter 24](../../part-05/24-csp-and-trusted-types/) (CSP and Trusted Types): building a strict Content Security Policy; chapter 130 covers `frame-ancestors`
- [Chapter 37](../37-module-federation-tradeoffs/) (module federation tradeoffs): the lighter alternative and its cost
- [Chapter 23](../../part-05/23-tokens-and-storage/) (tokens and storage): where a session token lives and what injected script can read; [chapter 124](../../part-24/124-embeddable-widgets/) (embeddable widgets): what cookie partitioning does to embedded sessions
- [Chapter 130](../../part-25/130-clickjacking-and-ui-redressing/) (clickjacking and UI redressing) and [chapter 132](../../part-25/132-hosting-untrusted-content/) (hosting untrusted content): the attacks frames still allow
