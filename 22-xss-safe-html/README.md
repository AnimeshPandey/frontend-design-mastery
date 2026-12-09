# 22 · XSS & Safe HTML

> textContent vs innerHTML — count sink executions for attacker strings.

## The problem

Untrusted strings assigned to `innerHTML` (or framework equivalents) become DOM XSS. A **text** sink stores data; an HTML sink parses markup and can run handlers/scripts. Measure with sink counters.

## How it works

![Diagram](../assets/22-xss-safe-html.svg)

- `renderText` → `textContentCalls`, never HTML sink.
- `renderUnsafeHtml` → increments `executedScripts` for script/on*/javascript: payloads.
- Trusted HTML is a separate, explicit path.

## The code

- [`createDomModel`](xss-safe-html.ts) — `renderText` / `renderUnsafeHtml`

## Run it

```bash
npx tsx 22-xss-safe-html/demo.ts
npx vitest run 22-xss-safe-html
```

<!-- demo-output:start -->
```text
SIMULATION: attacker string through innerHTML vs textContent
[1/3] Sink counters
path              innerHTML calls  textContent calls  script/handler execs
----------------  ---------------  -----------------  --------------------
unsafe innerHTML  1                0                  1                   
safe textContent  0                1                  0                   
[2/3] What changed
  innerHTML parsed markup and ran the onerror handler in the model.
  textContent stored the string as data — zero HTML sink executions.
[3/3] What the numbers mean
  Prefer text sinks for untrusted input; HTML sinks need a trust boundary.

RESULT: innerHTML execs=1; textContent execs=0.
        Attacker string via innerHTML → sink executions > 0; textContent path → 0.
```
<!-- demo-output:end -->

## Trade-offs

| | Escape/text | Sanitize HTML |
|---|---|---|
| Safety | Highest for plain text | Needs a vetted sanitizer |
| Rich content | Not enough | Comments/markdown |
| Mistakes | Rare | Easy to allow a dangerous tag |

## How it's done in production

- OWASP XSS Prevention
- DOMPurify (production)
- Trusted Types (chapter 24)

## Interview angle

1. Show a DOM XSS and fix it. *Follow-up:* Framework escaping limits.
2. Is innerHTML ever OK?
3. Sanitize vs escape.
4. Markdown-to-HTML risks.
5. javascript: / data: in href.
6. CSP as mitigation — not enough.
7. Safe typeahead highlights.
8. UGC HTML threat model.

## Red flags

- `dangerouslySetInnerHTML` without policy
- String-concat templates
- Homegrown regex sanitizer
- Ignoring URL sinks

## Challenges

1. **`sanitizeUrl`** — block javascript:/data:.
2. **`renderMarkdownSafe`** — subset without raw HTML.

## Go further

- Chapter 24 CSP + Trusted Types
- Chapter 13 highlight ranges
