# 24 · CSP & Trusted Types

> Level: L4 · Part 5 · Builds on: 22

> Strict CSP blocks inline scripts; Trusted Types reject string HTML sinks.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/24-csp-and-trusted-types/). Bug cases on this topic: [CSP Without Breaking Your Static Site](https://frontendcasebook.com/csp-inline-script/).
<!-- casebook:end -->

## The problem

XSS mitigations stack: escaping, sanitization, **CSP**, and **Trusted Types**. A strict `script-src` without `'unsafe-inline'` blocks inline scripts unless they carry its nonce or hash. TT makes assigning a raw string to an HTML sink throw.

## How it works

![Diagram: CSP, then sink, then TrustedHTML](diagram.svg)

- `parseCsp` + `evaluateScript` for inline/external/eval attempts.
- Nonce allowlist for inline.
- `createTtHtmlSink(true)` rejects strings; accepts `TrustedHTML`.

A policy is parsed into directives, and each script attempt is checked against `script-src` as inline, external or `eval`. A nonce on the policy allows a matching inline script, and a Trusted Types sink throws when it receives a plain string.

CSP is defense in depth: it limits the damage when an XSS bug slips through, so it complements output encoding and sanitizing rather than replacing them.

Allowlists of script hosts are weak in practice: an allowed host that serves JSONP, an old copy of a framework or user uploads lets an attacker run script inside the policy. Current guidance is a strict policy built on nonces or hashes with `'strict-dynamic'`, which trusts scripts that nonced scripts load and makes supporting browsers ignore the host list. Trusted Types needs `require-trusted-types-for 'script'` in the policy and named policies, best created once at startup; [chapter 129](../../part-25/129-dom-xss-gadgets-and-sanitizers/) shows why a pass-through default policy protects nothing.

The third comparison runs five `script-src` shapes against 7 attacks and 5 scripts the app needs (an inline bootstrap, `/app.js`, a tag manager loader, a script that loader inserts, and a chart library from a CDN). A host allowlist with `'unsafe-inline'` let 4 attacks run: injected inline script, an injected event handler, a JSONP callback on an allowed host and an old framework build on the allowed CDN, whose script gadgets turn markup into code. Dropping `'unsafe-inline'` left the last 2 and broke the inline bootstrap. A nonce stopped all of those but let 1 through: an injected `<base>` tag moved the nonced `/app.js` to the attacker's host, and the browser loaded it with the nonce attached. Adding `base-uri 'none'` brought attacks to 0, but the script the tag manager inserts has no nonce, so it was blocked. Adding `'strict-dynamic'` let that script load and let 1 attack through: trusted code that loads a URL read from the page now runs whatever the URL points at. Trusted Types closes that gap, because `script.src` then needs a `TrustedScriptURL` from a policy.

## The code

- [`evaluateScript`](csp-and-trusted-types.ts)
- [`createTtHtmlSink`](csp-and-trusted-types.ts)
- [`createTrustedTypesPolicy`](csp-and-trusted-types.ts)

## Run it

```bash
npx tsx chapters/part-05/24-csp-and-trusted-types/demo.ts
npx vitest run 24-csp-and-trusted-types
```

<!-- demo-output:start -->
```text
SIMULATION: strict CSP + Trusted Types HTML sink
[1/3] Script attempts under CSP
attempt             allowed  reason
------------------  -------  ---------------------
inline (no nonce)   false    inline script blocked
inline with nonce   true     nonce matched
external evil host  false    source not allowed
external /app.js    true     self
[2/3] Trusted Types sink
assignment               rejected  accepted
-----------------------  --------  --------
raw string → innerHTML   true      false
TrustedHTML → innerHTML  false     true
[3/3] Five policy shapes against 7 attacks and 5 legitimate scripts
script-src shape                            attacks that run (of 7)  legitimate scripts blocked (of 5)  what gets through
------------------------------------------  -----------------------  ---------------------------------  -------------------------------------------------------------------------------------------------------------------------
host allowlist + 'unsafe-inline'            4                        0                                  injected inline script; injected event handler; JSONP callback on an allowed host; old framework build on the allowed CDN
host allowlist                              2                        1                                  JSONP callback on an allowed host; old framework build on the allowed CDN
nonce                                       1                        1                                  injected <base> moving the nonced /app.js
nonce + base-uri 'none'                     0                        1                                  -
nonce + 'strict-dynamic' + base-uri 'none'  1                        0                                  trusted script loading a URL read from the page

RESULT: inline blocked=true; string sink rejected=true; TrustedHTML assigns=1.
        Strict CSP blocks inline scripts; string→HTML sink throws under Trusted Types.
        attacks that ran: allowlist + 'unsafe-inline' 4, allowlist 2, nonce 1, nonce + base-uri 0 (blocking 1 legitimate script), nonce + strict-dynamic + base-uri 1 (blocking 0).
```
<!-- demo-output:end -->

## Trade-offs

| | Enforce CSP | Report-only |
|---|---|---|
| Safety | Blocks | Observes |
| Breakage | Can brick the app | Safe to deploy first |
| TT | Hard fails bad sinks | Adopt gradually |

Enforcing CSP can break pages that rely on inline code, so ship report-only first and read the reports. Trusted Types adds a second gate at the sink, but adopting it means every string sent to an HTML or script sink needs a policy.

A host allowlist is only as strong as the weakest file on every allowed host, including hosts you do not control. Nonces move trust from hosts to the page's own markup, so they need `base-uri 'none'` beside them, and `'strict-dynamic'` moves part of it again, to whatever code the nonced scripts run.

**Model limits:** script-src checks for inline, external and eval cases with nonces; it omits hashes, report-only mode and Trusted Types default policies. The policy comparison matches hosts by prefix, gives every allowlist the same five hosts and models `base-uri` as the only other directive; it leaves out `object-src`, and attacks that need no script at all, such as dangling markup that leaks a token or a form posted to another site.

## How it's done in production

- MDN [Content Security Policy guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP): directives, nonces and hashes
- W3C [Trusted Types](https://www.w3.org/TR/trusted-types/): the sink-guarding spec this chapter models
- web.dev [Mitigate XSS with a strict CSP](https://web.dev/articles/strict-csp): nonce-based policy with `strict-dynamic`
- MDN [`Content-Security-Policy-Report-Only`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy-Report-Only): roll out without breaking pages

## Interview angle

1. How would you write a strict CSP for a single-page app? *Hint:* A nonce with `'strict-dynamic'`, `base-uri 'none'` and `object-src 'none'`, no `'unsafe-inline'`, tested in report-only mode first: that shape let 1 of 7 attacks run and broke none of the 5 scripts. *Follow-up:* Which attack still runs, and what closes it?
2. Why is a host allowlist weak? *Hint:* Any file on an allowed host counts: a JSONP callback and an old framework build still ran with `'unsafe-inline'` removed. *Follow-up:* How would you find such files on hosts you allow?
3. What does `base-uri 'none'` protect a nonce policy from? *Hint:* An injected `<base>` moved the nonced `/app.js` to the attacker's host and it ran with the nonce; with `base-uri 'none'` attacks dropped from 1 to 0. *Follow-up:* What else in the page can redirect a relative URL?
4. What does `'strict-dynamic'` buy and what does it cost? *Hint:* The tag manager's inserted script loaded again (0 blocked instead of 1), but trusted code that loads a URL from the page now runs it. *Follow-up:* How do Trusted Types limit that?
5. When do you choose a nonce over a hash? *Hint:* Nonces suit server-rendered pages with a fresh value per response; hashes suit static inline blocks that never change. *Follow-up:* What breaks nonces on a CDN-cached page (challenge 1)?
6. What problem do Trusted Types solve beyond CSP? *Hint:* They guard the DOM sinks: the demo's string assignment to `innerHTML` was rejected and only a `TrustedHTML` value got through. *Follow-up:* What does a pass-through default policy do to that guarantee?
7. How do you roll CSP out without breaking production? *Hint:* Ship report-only, fix each violation, then enforce route by route with an easy rollback (challenge 2 compares the two modes). *Follow-up:* How do you tell extension noise from real attacks in the reports?
8. Why is CSP a second line and not the fix for XSS? *Hint:* It limits what injected code can load and run, but the injection is still there, and attacks that need no script, such as dangling markup, get past `script-src`. *Follow-up:* What does output encoding catch that CSP cannot?

## Red flags

- `unsafe-inline` everywhere
- CSP as only defense
- No report-uri/report-to
- String HTML sinks with TT off

## Challenges

1. **`createNoncePipeline`**: a fresh nonce per request, attached to allowed inline scripts.
2. **`createCspMode`**: report-only versus enforce, with violation metrics.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-05/24-csp-and-trusted-types).

## Go further

- [Chapter 22](../22-xss-safe-html/) XSS sinks
- [Chapter 26](../../part-06/26-ssr-hydration/) (SSR and hydration): the server-rendered pages that nonces suit
- [Chapter 129](../../part-25/129-dom-xss-gadgets-and-sanitizers/) (DOM XSS, gadgets and sanitizers): Trusted Types policies that hold
