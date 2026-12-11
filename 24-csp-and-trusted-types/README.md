# 24 · CSP & Trusted Types

> Level: L4 · Part 5 · Builds on: 22

> Strict CSP blocks inline scripts; Trusted Types reject string HTML sinks.

## The problem

XSS mitigations stack: escaping, sanitization, **CSP**, and **Trusted Types**. A strict `script-src` without `'unsafe-inline'` blocks inline scripts unless nonced. TT makes assigning a raw string to an HTML sink throw.

## How it works

![Diagram](../assets/24-csp-and-trusted-types.svg)

- `parseCsp` + `evaluateScript` for inline/external/eval attempts.
- Nonce allowlist for inline.
- `createTtHtmlSink(true)` rejects strings; accepts `TrustedHTML`.

A policy is parsed into directives, and each script attempt is checked against `script-src` as inline, external or `eval`. A nonce on the policy allows a matching inline script, and a Trusted Types sink throws when it receives a plain string.

CSP is defense in depth: it limits the damage when an XSS bug slips through, so it complements output encoding and sanitizing rather than replacing them.

## The code

- [`evaluateScript`](csp-and-trusted-types.ts)
- [`createTtHtmlSink`](csp-and-trusted-types.ts)
- [`createTrustedTypesPolicy`](csp-and-trusted-types.ts)

## Run it

```bash
npx tsx 24-csp-and-trusted-types/demo.ts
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
[3/3] What the numbers mean
  CSP blocks inline/unowned scripts; Trusted Types rejects string HTML sinks.

RESULT: inline blocked=true; string sink rejected=true; TrustedHTML assigns=1.
        Strict CSP blocks inline scripts; string→HTML sink throws under Trusted Types.
```
<!-- demo-output:end -->

## Trade-offs

| | Enforce CSP | Report-only |
|---|---|---|
| Safety | Blocks | Observes |
| Breakage | Can brick the app | Safe to deploy first |
| TT | Hard fails bad sinks | Adopt gradually |

Enforcing CSP can break pages that rely on inline code, so ship report-only first and read the reports. Trusted Types adds a second gate at the sink, but adopting it means every HTML assignment needs a policy.

**Model limits:** script-src checks for inline, external and eval cases with nonces; it omits hashes, strict-dynamic, other directives, report-only mode and Trusted Types default policies.

## How it's done in production

- MDN Content Security Policy
- W3C Trusted Types
- Nonce pipelines with SSR (ch 26)
- MDN [Content Security Policy guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) — directives, nonces and hashes
- W3C [Trusted Types](https://www.w3.org/TR/trusted-types/) — the sink-guarding spec this chapter models
- web.dev [Mitigate XSS with a strict CSP](https://web.dev/articles/strict-csp) — nonce-based policy with `strict-dynamic`
- MDN [`Content-Security-Policy-Report-Only`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy-Report-Only) — roll out without breaking pages

## Interview angle

1. How would you draft a strict CSP for a single-page app? *Hint:* Use a nonce-based script-src with strict-dynamic, no unsafe-inline, object-src none and base-uri none, and test it in report-only first. *Follow-up:* Third parties.
2. When do you choose a nonce over a hash for inline scripts? *Hint:* Nonces suit dynamic server-rendered pages with a fresh value per response, while hashes suit static inline blocks that never change. *Follow-up:* What breaks nonces on a CDN-cached page?
3. What problem does Trusted Types solve beyond CSP? *Hint:* Trusted Types guards the DOM sinks themselves, so injected strings that never touch a script URL still cannot reach innerHTML. *Follow-up:* What does a Trusted Types policy actually do?
4. What do you look for when you deploy CSP in report-only mode first? *Hint:* Look for legitimate inline code, third-party scripts and extensions that would break, and tune the policy until reports go quiet. *Follow-up:* How long do you leave report-only on?
5. Which classic CSP bypasses should you know about? *Hint:* Allowlisted JSONP endpoints, open redirects, user-uploaded scripts on allowed origins and base tag injection. *Follow-up:* Which of these does strict-dynamic address?
6. How do SSR and hydration affect CSP nonces? *Hint:* Each response needs a fresh nonce, and cached HTML or streamed chunks must carry the matching value. *Follow-up:* What happens to a streamed chunk without a nonce?
7. How do you weigh enforcement against breakage risk? *Hint:* Run report-only, fix violations, then enforce progressively per route, keeping an easy rollback. *Follow-up:* What is your rollback if enforcement breaks checkout?
8. How do you measure the XSS attempts CSP blocks in production? *Hint:* Collect report-to or report-uri violations, group them by directive and blocked URI, and separate extension noise from real attacks. *Follow-up:* How do you stop reports from becoming a DoS vector?

## Red flags

- `unsafe-inline` everywhere
- CSP as only defense
- No report-uri/report-to
- String HTML sinks with TT off

## Challenges

1. **`createNoncePipeline`** — a fresh nonce per request, attached to allowed inline scripts.
2. **`createCspMode`** — report-only versus enforce, with violation metrics.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/24-csp-and-trusted-types).

## Go further

- Chapter 22 XSS sinks
- Chapter 26 SSR nonce propagation
