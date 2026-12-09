# 24 · CSP & Trusted Types

> Strict CSP blocks inline scripts; Trusted Types reject string HTML sinks.

## The problem

XSS mitigations stack: escaping, sanitization, **CSP**, and **Trusted Types**. A strict `script-src` without `'unsafe-inline'` blocks inline scripts unless nonced. TT makes assigning a raw string to an HTML sink throw.

## How it works

![Diagram](../assets/24-csp-and-trusted-types.svg)

- `parseCsp` + `evaluateScript` for inline/external/eval attempts.
- Nonce allowlist for inline.
- `createTtHtmlSink(true)` rejects strings; accepts `TrustedHTML`.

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

## How it's done in production

- MDN Content Security Policy
- W3C Trusted Types
- Nonce pipelines with SSR (ch 26)

## Interview angle

1. Draft a strict CSP for a SPA. *Follow-up:* Third parties.
2. Nonce vs hash for inline.
3. What TT solves beyond CSP?
4. Report-only first — what do you look for?
5. Classic CSP bypasses (awareness).
6. SSR/hydration nonces.
7. Enforcement vs breakage.
8. Measure XSS blocked in prod.

## Red flags

- `unsafe-inline` everywhere
- CSP as only defense
- No report-uri/report-to
- String HTML sinks with TT off

## Challenges

1. **`createNoncePipeline`** — per-request nonces.
2. **`createCspMode`** — report-only vs enforce metrics.

## Go further

- Chapter 22 XSS sinks
- Chapter 26 SSR nonce propagation
