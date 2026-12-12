# 22 · XSS & Safe HTML

> Level: L3 · Part 5 · Builds on: none

> textContent against innerHTML: count sink executions for attacker strings.

## The problem

Untrusted strings assigned to `innerHTML` (or framework equivalents) become DOM XSS. A **text** sink stores data; an HTML sink parses markup and can run handlers/scripts. Measure with sink counters.

Frameworks escape by default, but escape hatches such as dangerouslySetInnerHTML and URL attributes still reach the same sinks.

## How it works

![Diagram](../assets/22-xss-safe-html.svg)

- `renderText` → `textContentCalls`, never HTML sink.
- `renderUnsafeHtml` → increments `executedScripts` for script/on*/javascript: payloads.
- Trusted HTML is a separate, explicit path.

The unsafe path models what the browser would do with markup: a script tag, an inline handler or a javascript: URL counts as an execution. The text path never builds markup, so its execution count stays at zero by construction.

Markup that passes a sanitizer can still change what code does: an `id` or `name` attribute can shadow a global the app reads (DOM clobbering), and a library that reads `data-` attributes can turn harmless markup into script (a script gadget). Order matters too. Sanitize last, after markdown rendering or any other transformation, because a later step can rebuild what the sanitizer removed. [Chapter 129](../129-dom-xss-gadgets-and-sanitizers/) measures these attacks against real sanitizer settings.

## The code

- [`createDomModel`](xss-safe-html.ts): `renderText` / `renderUnsafeHtml`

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

Escaping is the default for text, and sanitizing is only for content that must keep markup and must come from a maintained library with an allowlist. Even then, pair it with CSP so one missed tag is not a full compromise.

**Model limits:** counts three kinds of payload as executions; it omits mutation XSS, sanitiser bypasses, DOM clobbering and escaping for URL, CSS and attribute contexts.

## How it's done in production

- OWASP [Cross Site Scripting](https://owasp.org/www-community/attacks/xss/): stored, reflected and DOM variants
- OWASP [XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html): output encoding rules by context
- [DOMPurify](https://github.com/cure53/DOMPurify): the maintained sanitizer to use instead of a regex
- MDN [`innerHTML` security considerations](https://developer.mozilla.org/en-US/docs/Web/API/Element/innerHTML): why `textContent` is the safe default

## Interview angle

1. Show a DOM XSS and fix it. *Hint:* Assigning location.hash to innerHTML runs attacker markup; render it with textContent or a text node instead. *Follow-up:* Framework escaping limits.
2. When, if ever, is innerHTML acceptable? *Hint:* Only for trusted, static or sanitized strings through an explicit, reviewed path, never for raw user input. *Follow-up:* Who reviews that path?
3. What is the difference between sanitizing and escaping? *Hint:* Escaping turns markup into inert text, while sanitizing keeps allowed markup and strips the dangerous parts. *Follow-up:* Which one do you apply first, and when?
4. What are the risks in a markdown-to-HTML pipeline? *Hint:* Markdown can embed raw HTML and link URLs, so render a safe subset and sanitize URLs and any HTML output. *Follow-up:* Where would you put the sanitizer in the pipeline?
5. Why are javascript: and data: URLs dangerous in href attributes? *Hint:* They run script or load attacker-controlled documents when followed, so allow only http, https and mailto. *Follow-up:* What else could appear in a URL attribute?
6. Why is CSP a mitigation and not a complete fix? *Hint:* CSP limits what injected script can do but does not remove the injection, and misconfigured policies are common. *Follow-up:* What does a nonce add?
7. How do typeahead highlights stay safe from XSS? *Hint:* Return match ranges and build mark elements from text nodes, so user text never becomes markup. *Follow-up:* Why does escaping the query alone fall short?
8. How do you threat-model user-generated HTML in comments? *Hint:* List sources, sinks and audience, then choose sanitization, CSP and Trusted Types layers for the highest-risk path. *Follow-up:* How do you handle stored XSS from old data?

## Red flags

- `dangerouslySetInnerHTML` without policy
- String-concat templates
- Homegrown regex sanitizer
- Ignoring URL sinks

## Challenges

1. **`sanitizeUrl`**: block javascript: and data: schemes and return a safe URL.
2. **`renderMarkdownSafe`**: render a markdown subset that never emits raw HTML.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/22-xss-safe-html).

## Go further

- [Chapter 24](../24-csp-and-trusted-types/) CSP + Trusted Types
- [Chapter 13](../13-typeahead/) highlight ranges
- [Chapter 129](../129-dom-xss-gadgets-and-sanitizers/) (DOM XSS, gadgets and sanitizers): what gets past a sanitizer
