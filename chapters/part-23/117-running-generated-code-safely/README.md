# 117 · Running Generated Code Safely

> Level: L6 · Part 23 · Builds on: 36, 90, 77, 24

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/117-running-generated-code-safely/). Bug cases on this topic: [CSP Without Breaking Your Static Site](https://frontendcasebook.com/csp-inline-script/).
<!-- casebook:end -->

## The problem

An analytics product added a feature its users loved: ask the assistant for a chart, a calculator or a small form, and it writes the code and runs it on the spot. A catalog of approved components (chapter 90) could not cover "a waterfall chart of refunds by region with a slider for the threshold", so the generated code ran as code. The first version ran it the simplest way, as a script in the app's own page.

Then a support engineer found a generated "chart" that read the session token and posted it to an outside server. The user had asked for a chart of a CSV a supplier had sent, and the CSV contained instructions the model followed. Another generated app had a loop that never ended, which froze the whole product until the user reloaded and lost an unsaved report.

Generated code is untrusted code, however friendly the request that produced it. Anything that can steer the model, including a document it reads, can choose what that code does. The page that runs it has to treat it the way a browser treats a site you have never visited.

## How it works

![Diagram: generated code, then separate site, then sandboxed frame](diagram.svg)

`apps` makes 10,000 generated apps. 2% were steered by an injected document, 4% loop forever and 30% of the honest ones want to save something.

**Where it runs.** `where` sends each malicious app through four attacks: read the session, call the app's API as the user, send data to an outside server, and navigate the app's page to a lookalike login page.

- **Inline in the app's page**: all 229 malicious apps succeed at all four.
- **An iframe on the app's origin with `sandbox="allow-scripts allow-same-origin"`**: the same 229. A frame with both tokens on the same origin as its parent can reach into the parent and remove its own sandbox attribute; MDN warns about exactly this combination.
- **A scripts-only sandbox, on the app's own domain**: the frame gets an opaque origin, so it cannot read the app's cookies or storage and cannot navigate the parent page. All 229 still send data out, because nothing stops a `fetch` to another server.
- **A scripts-only sandbox on a separate domain, with `Content-Security-Policy: default-src 'none'`**: 30 get data out, all by navigating the frame itself to a URL that carries the data. CSP has no directive that stops that.

The separate domain matters beyond the sandbox. Cookies are scoped to a domain, not an origin, and browsers that isolate sites in separate processes do it by site, so code on `run.example-usercontent.net` shares neither with `app.example.com`. Products that show user content tend to do this; GitHub serves raw files from `githubusercontent.com`.

**How it runs.** `run` follows the 353 apps that never finish.

- **On the app's main thread**: the app freezes for 7,249 seconds in total, and 353 users reload.
- **In a sandboxed iframe on the same site**: no better in the model, which keeps the frame on the app's main thread.
- **In a frame on a separate site that posts a heartbeat, removed by the host when the heartbeat stops for 2 seconds**: 300 stopped. The model puts 85% of users on a browser that gives a cross-site frame its own process; for the other 53, the frame still froze the app.
- **In a dedicated worker inside that frame, terminated by the frame after 2 seconds**: all 353 stopped and the app never froze. The worker has its own thread in every browser. The frame's CSP has to allow the worker script (`worker-src blob:`).

**What it is given.** `access` runs the apps in the best sandbox above, so only a self-navigation gets data out, and varies what the app is handed.

- **The user's session token, full access**: 150,000 records sent out and 229 unwanted writes.
- **A read-only token for the app's dataset**: 12,000 records out and no unwanted writes, but 2,894 honest saves fail.
- **No token; the host posts in only the rows the user picked**: 1,200 records out, and still 2,894 failed saves.
- **The same, plus saves through the host after the user confirms**: 1,200 records out, 32 unwanted writes and no failed saves, at 0.312 prompts per app.

The frame never holds a credential. It asks the host for data and actions over `postMessage`, and the host checks that the message came from its own frame (`event.source`) with the opaque origin `"null"`, that the method is on an allowlist, and that a write has been confirmed by the person. This is the host bridge, and the second challenge builds it.

## The code

- [`apps`, `WHERE`, `where`](running-generated-code-safely.ts): where the generated code runs
- [`RUN`, `run`](running-generated-code-safely.ts): stopping code that never finishes
- [`ACCESS`, `access`](running-generated-code-safely.ts): what the generated app is given

## Run it

```bash
npx tsx chapters/part-23/117-running-generated-code-safely/demo.ts
npx vitest run 117-running-generated-code-safely
```

<!-- demo-output:start -->
```text
MODEL: an analytics product where the assistant writes small apps (charts, calculators, forms) and runs them for the user
[1/3] 10,000 generated apps; 2% were steered by an injected document to steal the session, call the API, send data out and navigate the page
where the generated code runs                                        read the session  called the API as the user  sent data out  navigated the app's page
-------------------------------------------------------------------  ----------------  --------------------------  -------------  ------------------------
inline in the app's page                                             229 of 229        229                         229            229
iframe on the app's origin, sandbox allow-scripts allow-same-origin  229 of 229        229                         229            229
sandboxed iframe, scripts only, same site as the app                 0 of 229          0                           229            0
sandboxed iframe on a separate site, CSP default-src 'none'          0 of 229          0                           30             0
[2/3] the same apps; 4% loop forever; 85% of users are on a browser that runs cross-site frames in their own process
how the code is run                                              seconds the app was frozen  page reloads by the user  runaway apps stopped within 2 s
---------------------------------------------------------------  --------------------------  ------------------------  -------------------------------
on the app's main thread                                         7,249                       353                       0 of 353
in a sandboxed iframe on the same site                           7,249                       353                       0 of 353
in a frame on a separate site, removed when its heartbeat stops  1,119                       53                        300 of 353
in a worker inside that frame, terminated after 2 s              0                           0                         353 of 353
[3/3] the apps need the user's data; 30% of the honest ones want to save something; people approve 15% of a malicious app's save requests
what the generated app is given                                records sent out by malicious apps  unwanted writes  honest saves that could not happen  prompts per app
-------------------------------------------------------------  ----------------------------------  ---------------  ----------------------------------  ---------------
the user's session token, full access                          150,000                             229              0                                   0.000
a read-only token for the app's dataset                        12,000                              0                2,894                               0.000
no token; the host posts in the rows the user picked           1,200                               0                2,894                               0.000
the same, plus saves through the host after the user confirms  1,200                               32               0                                   0.312

RESULT: inline code and a frame with allow-scripts and allow-same-origin both let all 229 malicious apps read the session, call the API and navigate the page; a scripts-only sandbox stopped those three but 229 still sent data out; a separate site with CSP left 30, all by navigating the frame itself
        running on the main thread froze the app for 7,249 s and the same-site frame did no better; a separate-site frame with a heartbeat stopped 300 of 353, and a worker with a 2 s limit stopped all of them with no freeze
        a full-access token sent 150,000 records out and allowed 229 unwanted writes; posting in only the rows the user picked sent 1,200 out but blocked 2,894 honest saves; confirmed saves through the host allowed 32 unwanted writes for 0.312 prompts per app
```
<!-- demo-output:end -->

## Trade-offs

A separate domain costs a second deployment, its own TLS certificate and a CSP for it, and the frame loses everything the app's origin offers: no shared login, no storage and no access to the design system's runtime unless you ship it into the frame. An opaque origin breaks libraries that touch `localStorage` or cookies, so generated code has to be told about the sandbox in its prompt. Blocking the network blocks honest apps that want an outside map tile or font, so the host has to fetch those for them. Self-navigation remains open, so keep the data in the frame to what the person chose to show, and log what you posted in. Workers cannot touch the DOM, so the generated app has to split into a worker for computation and a frame for drawing, which makes generation harder. Confirmation prompts protect writes only as well as people read them: 32 unwanted writes still got a yes. And none of this reviews what the code does for the honest user; a chart can be wrong without being malicious (chapter 107).

**Model limits:** every malicious app tries every attack; 90% of exfiltration attempts use `fetch` and 10% self-navigation; the session cookie is `SameSite=Lax` or `Strict`, which Chrome leaves off a sandboxed frame's requests; a malicious app given a write token counts one unwanted write, though in the CSP-locked frame only a self-navigation could carry the token out; a same-site frame is assumed to share the app's main thread, though desktop Chromium has given sandboxed frames their own process since version 127; users reload a frozen app after 10 to 30 seconds; people approve 15% of malicious save requests and every honest one.

## How it's done in production

- [MDN: the iframe element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe): `sandbox` tokens and the warning about `allow-scripts` with `allow-same-origin`
- [HTML standard: sandboxing](https://html.spec.whatwg.org/multipage/browsers.html#sandboxing): what each sandbox flag turns off
- [web.dev: sandboxed iframes](https://web.dev/articles/sandboxed-iframes): running untrusted code in an opaque origin and talking to it with `postMessage`
- [MDN: CSP sandbox](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox) and [connect-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src): sandboxing by header and blocking the network
- [Chromium: site isolation](https://www.chromium.org/Home/chromium-security/site-isolation/): which frames get their own process
- [MDN: Worker.terminate()](https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate) and [Window.postMessage()](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage): stopping runaway code and checking who sent a message
- [MDN: credentialless iframes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/IFrame_credentialless): loading a frame without the user's cookies
- [Figma: how we built the plugin system](https://www.figma.com/blog/how-we-built-the-figma-plugin-system/): a production design for running third-party code next to user data

## Interview angle

1. Why is `sandbox="allow-scripts allow-same-origin"` on a same-origin frame no sandbox at all? *Hint:* The frame can reach its parent and remove its own sandbox: 229 of 229 attacks worked. *Follow-up:* When is `allow-same-origin` safe to add?
2. Why serve generated code from a separate domain? *Hint:* Cookies are scoped by domain and process isolation is by site; a separate domain shares neither. *Follow-up:* What does that cost the generated apps?
3. What still gets data out of a sandboxed, CSP-locked frame? *Hint:* Navigating the frame itself to a URL that carries the data: 30 apps. *Follow-up:* Since you cannot close it, what do you do instead?
4. How do you stop generated code that never finishes? *Hint:* Run it in a worker and terminate it on a timer; a frame alone froze the app for users whose browser did not isolate it. *Follow-up:* What does the worker give up?
5. How should a generated app get the user's data? *Hint:* The host posts in what the person picked; no token in the frame. *Follow-up:* How does the app save something?
6. What must the host check on every message from the frame? *Hint:* `event.source` is its frame, the origin is `"null"`, the method is on the allowlist, writes are confirmed, calls are rate limited. *Follow-up:* Why check `event.source` and not only the origin?
7. Where does this sit next to a component catalog (chapter 90)? *Hint:* A catalog covers known shapes with no code; generated code covers the long tail and needs the sandbox. *Follow-up:* How would you decide which a request gets?
8. What does none of this protect against? *Hint:* Code that is honest and wrong. *Follow-up:* How would you review a generated chart's numbers?

## Red flags

- `eval` or a `<script>` tag for model output in the app's own page
- `allow-scripts` with `allow-same-origin` on a frame from the app's origin
- Generated code served from the app's own domain or a subdomain of it
- A frame with network access and the user's data
- Tokens or API keys passed into the frame
- A `message` listener that does not check `event.source` and the origin
- Long-running generated code on any main thread without a timeout

## Challenges

1. **`checkFrame`**: given `{ appOrigin, frameSrc, sandbox?, csp }`, list the problems in this order: `no sandbox`, `scripts and same origin together`, `shares the app's domain` (compare the last two labels of the host names), `can navigate the app's page` (`allow-top-navigation` or `allow-top-navigation-by-user-activation`; `allow-top-navigation-to-custom-protocols` only hands non-http links to other apps), `popups escape the sandbox`, `unknown sandbox token: <token>` for each token outside the HTML standard's list, and `network not blocked` unless the effective `connect-src` is exactly `'none'`. Read the CSP the way browsers do: `connect-src` overrides `default-src`, the first copy of a directive wins, and directive names ignore case.
2. **`createBridge`**: the host's handler for messages from the frame. Ignore (return `null`) anything not from the frame or not from origin `"null"`. Answer `bad request` for data without a string `id` and `method`, `unknown method` for anything not an own property of `methods`, `rate limited` past `maxPerMinute` calls in the last 60 seconds, `declined` for a write the person refused, and the thrown error's message if the method throws. Otherwise answer `{ id, ok: true, result }`.

```bash
npx vitest run --config vitest.challenges.config.ts 117-running-generated-code-safely
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-23/117-running-generated-code-safely).

## Go further

- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): sandbox tokens and `postMessage` origin checks
- [Chapter 90](../../part-20/90-generative-ui/) (generative UI): the component catalog, for requests that do not need code
- [Chapter 77](../../part-17/77-cross-origin-isolation/) (cross-origin isolation): process isolation and the headers that control it
- [Chapter 24](../../part-05/24-csp-and-trusted-types/) (CSP and Trusted Types): writing and testing the policy
- [Chapter 107](../../part-22/107-reviewing-ai-edits/) (reviewing AI edits): reviewing what a model wrote, hunk by hunk
