# 22 · XSS & Safe HTML

> Level: L3 · Part 5 · Builds on: none

> textContent against innerHTML: count sink executions for attacker strings.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/22-xss-safe-html/). Bug cases on this topic: [Prompt Injection Meets XSS](https://frontendcasebook.com/prompt-injection-xss/), [Rendering Model Markdown Safely in React](https://frontendcasebook.com/markdown-render-sanitize/), [innerHTML and the XSS Trap](https://frontendcasebook.com/xss-innerhtml-trap/).
<!-- casebook:end -->

## The problem

Untrusted strings assigned to `innerHTML` (or framework equivalents) can become DOM XSS. A **text** sink stores data; an HTML sink parses markup and can run handlers/scripts. Measure with sink counters.

Frameworks escape by default, but escape hatches such as dangerouslySetInnerHTML still reach the same sinks, and URL attributes still need a scheme check: React 19 blocks `javascript:` URLs and no other scheme, and Vue leaves the check to you.

## How it works

![Diagram: HTML, then textContent, then safe](diagram.svg)

- `renderText` → `textContentCalls`, never HTML sink.
- `renderUnsafeHtml` → increments `executedScripts` for script/on*/javascript: payloads.
- Trusted HTML is a separate, explicit path.

The unsafe path counts a script tag, an inline handler or a javascript: URL as an execution. A browser is narrower: a `<script>` inserted through `innerHTML` never runs and a `javascript:` link runs when clicked, but an `onerror` handler like the demo's fires as soon as the image fails to load. The text path never builds markup, so its execution count stays at zero by construction.

Markup that passes a sanitizer can still change what code does: an `id` or `name` attribute can shadow a global the app reads (DOM clobbering), and a library that reads `data-` attributes can turn harmless markup into script (a script gadget). Order matters too. Sanitize last, after markdown rendering or any other transformation, because a later step can rebuild what the sanitizer removed. [Chapter 129](../../part-25/129-dom-xss-gadgets-and-sanitizers/) measures these attacks against real sanitizer settings.

The third comparison shows why escaping depends on where the value lands. `breakouts` places 6 attack strings in 5 contexts (element text, a quoted attribute, an unquoted attribute, an `href` and a string inside a script) and counts those that start markup, leave their attribute or string, or run as a URL. With no escaping, 15 of 30 placements broke out. Escaping only `<`, `>` and `&` stopped text injection but still let 11 through: 10 through the quotes and spaces it left alone, 1 as a `javascript:` URL. Full HTML escaping, quotes included, brought it to 5: spaces still end an unquoted attribute, and `javascript:alert(1)` contains nothing to escape. It is also wrong inside a script, where `&quot;` is not decoded and shows up as literal text. An encoder chosen for each context (HTML entities for text and attributes, every symbol encoded in an unquoted attribute, a scheme allowlist for URLs, JSON with `<` written as `\u003c` for script strings) let none through.

## The code

- [`createDomModel`](xss-safe-html.ts): `renderText` / `renderUnsafeHtml`

## Run it

```bash
npx tsx chapters/part-05/22-xss-safe-html/demo.ts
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
[3/3] 6 attack strings in 5 output contexts: how many break out under each escaping approach
escaping                       text  quoted attribute  unquoted attribute  href  script string  total of 30
-----------------------------  ----  ----------------  ------------------  ----  -------------  -----------
no escaping                    2     2                 5                   3     3              15
escape < > & only              0     2                 4                   3     2              11
full HTML escaping everywhere  0     0                 4                   1     0              5
an encoder for each context    0     0                 0                   0     0              0

RESULT: innerHTML execs=1; textContent execs=0.
        Attacker string via innerHTML → sink executions > 0; textContent path → 0.
        30 placements: no escaping let 15 break out; escaping < > & only 11; full HTML escaping 5, all in unquoted attributes and href; an encoder per context 0.
```
<!-- demo-output:end -->

## Trade-offs

| | Escape/text | Sanitize HTML |
|---|---|---|
| Safety | Highest for plain text | Needs a vetted sanitizer |
| Rich content | Not enough | Comments/markdown |
| Mistakes | Rare | Easy to allow a dangerous tag |

Escaping is the default for text, and sanitizing is only for content that must keep markup and must come from a maintained library with an allowlist. Even then, pair it with CSP so one missed tag is not a full compromise.

Escaping is only safe for the context it was written for. Templating engines that know the context, and framework text bindings, do this choice for you; hand-built strings and attribute values set from user input are where it goes wrong.

**Model limits:** counts three kinds of payload as executions; it omits mutation XSS, sanitiser bypasses and DOM clobbering. The context comparison checks breakouts with simple string rules on 6 payloads, and leaves out CSS contexts, single-quoted attributes and template literals.

## How it's done in production

- OWASP [Cross Site Scripting](https://community.owasp.org/attacks/xss/): stored, reflected and DOM variants
- OWASP [XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html): output encoding rules by context
- [DOMPurify](https://github.com/cure53/DOMPurify): the maintained sanitizer to use instead of a regex
- MDN [`innerHTML` security considerations](https://developer.mozilla.org/en-US/docs/Web/API/Element/innerHTML#security_considerations): why `textContent` is the safe default

## Interview angle

1. Show a DOM XSS and fix it. *Hint:* An image tag with an onerror handler ran once through `innerHTML` and never through `textContent`. *Follow-up:* Where does framework escaping stop protecting you?
2. When, if ever, is `innerHTML` acceptable? *Hint:* Only for trusted, static or sanitized strings through an explicit, reviewed path, never for raw user input. *Follow-up:* Who reviews that path?
3. Why is escaping `<` and `>` not enough? *Hint:* It stopped markup in text but 11 of 30 placements still broke out, through quotes, spaces in unquoted attributes and a `javascript:` URL. *Follow-up:* Which characters does an attribute value need escaped?
4. Is full HTML escaping safe everywhere? *Hint:* No: 5 placements still broke out, because spaces end an unquoted attribute and `javascript:` has nothing to escape. *Follow-up:* What does HTML escaping do to a value inside a script tag?
5. How do you put user data into an inline script safely? *Hint:* Serialize it as JSON and write `<` as `\u003c`, or `</script>` ends the script block whatever the JavaScript escaping. *Follow-up:* Why is a separate JSON script element or a data attribute often better?
6. Why are `javascript:` and `data:` URLs dangerous in `href`? *Hint:* A `javascript:` URL runs script in the page when followed, and `data:` can carry attacker HTML that browsers block only as a top-level page, so allow only listed schemes such as http, https and mailto (challenge 1). *Follow-up:* What else can appear in a URL attribute?
7. What are the risks in a markdown-to-HTML pipeline? *Hint:* Markdown can embed raw HTML and link URLs, so render a safe subset and sanitize last, after every transformation (challenge 2). *Follow-up:* Where would you put the sanitizer?
8. Why is CSP a mitigation and not a fix? *Hint:* It limits what injected script can do but leaves the injection in place, and misconfigured policies are common. *Follow-up:* What does a nonce add?

## Red flags

- `dangerouslySetInnerHTML` without policy
- String-concat templates
- Homegrown regex sanitizer
- Ignoring URL sinks

## Challenges

1. **`sanitizeUrl`**: block javascript: and data: schemes and return a safe URL.
2. **`renderMarkdownSafe`**: render a markdown subset that never emits raw HTML.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-05/22-xss-safe-html).

## Go further

- [Chapter 24](../24-csp-and-trusted-types/) CSP + Trusted Types
- [Chapter 13](../../part-03/13-typeahead/) highlight ranges
- [Chapter 129](../../part-25/129-dom-xss-gadgets-and-sanitizers/) (DOM XSS, gadgets and sanitizers): what gets past a sanitizer
