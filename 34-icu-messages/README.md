# 34 · ICU Messages

> Level: L3 · Part 9 · Builds on: none

> ICU-like plural/select; safe interpolation.

## The problem

Building a sentence by concatenating strings, such as the count plus the word items, works in English and fails elsewhere: Polish has different forms for 1, 2 to 4 and 5 or more, and word order changes between languages. Interpolating user text into a message is also an injection route when the result goes into HTML. A message format with plural and select rules, plus escaped interpolation, fixes both.

## How it works

![Diagram](../assets/34-icu-messages.svg)

A `Catalog` maps message keys to a string, a `PluralForms` object (`one`, `few`, `many`, `other`) or a `SelectForms` object. The formatter picks the plural category for the locale and count, substitutes `#` with the number, and escapes interpolated values with `escapeHtml`, which reports how many characters it escaped. The demo prints English one and other forms and Polish one, few and many forms such as `3 elementy` and `5 elementów`, and shows that formatting `<img src=x onerror=alert(1)>` as a name is escaped instead of opening a sink.

## The code

- [`formatMessage`](icu-messages.ts), [`escapeHtml`](icu-messages.ts)

## Run it

```bash
npx tsx 34-icu-messages/demo.ts
npx vitest run 34-icu-messages
```

<!-- demo-output:start -->
```text
SIMULATION: ICU plurals EN/PL + safe interpolation
[1/3] Plural forms
locale  count  message    
------  -----  -----------
en      1      1 item     
en      5      5 items    
pl      1      1 element  
pl      3      3 elementy 
pl      5      5 elementów
[2/3] Interpolation safety
path           sink/escaped  text preview                            
-------------  ------------  ----------------------------------------
unsafe concat  sink open     <img src=x onerror=alert                
formatter      2             Hello, &lt;img src=x onerror=alert(1)&gt
[3/3] What the numbers mean
  Message catalogs pick plural categories; escaping blocks XSS sinks.

RESULT: PL few(3)="3 elementy"; escaped=2 in safe hello.
        ICU-like plural/select + escaped interpolation.
```
<!-- demo-output:end -->

## Trade-offs

ICU message syntax is the widely supported standard, so translators and tools understand it, but nested plural and select forms get hard to read and need review by speakers. Fluent handles grammar with more expressive messages and a smaller ecosystem. Shipping every locale in the bundle is simple but heavy, so load catalogs lazily per locale, and use pseudo-localization to find hard-coded strings and layout overflow before translations arrive.

The syntax in this chapter is ICU MessageFormat, now called MessageFormat 1. Unicode has since published MessageFormat 2 as part 9 of the CLDR specification (LDML), with a new syntax, explicit selectors and functions, and a stability policy for the functions it defines. A built-in `Intl.MessageFormat` for it is still a Stage 1 proposal at TC39, so no browser ships one. For a new product, the `messageformat` package implements MessageFormat 2 in JavaScript and acts as a polyfill for the proposed API; for an existing ICU catalog, keep the MF1 strings and compile them to MF2 with `@messageformat/icu-messageformat-1` when you move, so translators are not asked to rewrite everything at once.

**Model limits:** plural categories for a few locales and `#` substitution; it omits nested select and plural messages, ordinal rules, number and date formatting, and loading catalogs per locale.

## How it's done in production

- ICU [Formatting messages](https://unicode-org.github.io/icu/userguide/format_parse/messages/): the plural and select syntax this chapter models
- FormatJS [`intl-messageformat`](https://formatjs.github.io/docs/intl-messageformat/): an ICU formatter for JavaScript
- MDN [`Intl.PluralRules`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/PluralRules): the platform's plural category selector
- CLDR [Plural rules](https://cldr.unicode.org/index/cldr-spec/plural-rules): where the one, few and many categories are defined
- [Project Fluent](https://projectfluent.org/): the alternative message format with richer grammar
- [Unicode MessageFormat 2](https://messageformat.unicode.org/) and [LDML part 9: MessageFormat](https://unicode.org/reports/tr35/tr35-messageFormat.html): the successor syntax and its specification
- [TC39 proposal: Intl.MessageFormat](https://github.com/tc39/proposal-intl-messageformat): the built-in API, still at Stage 1
- [messageformat](https://github.com/messageformat/messageformat): a JavaScript implementation of MessageFormat 2, plus a compiler from MF1

## Interview angle

1. Why does string concatenation fail for internationalization? *Hint:* Word order, gender and plural forms differ by language, so a translatable unit must be a whole sentence with placeholders. *Follow-up:* How do you handle a sentence with two plurals?
2. How do ICU message format and Fluent compare? *Hint:* ICU is the common standard with plural and select syntax, while Fluent allows richer grammar per message but has a smaller ecosystem. *Follow-up:* When would you choose Fluent?
3. How do you bundle and ship message catalogs? *Hint:* Ship one catalog per locale, loaded on demand, and fall back to a default locale for missing keys. *Follow-up:* What do you show while a catalog loads?
4. What is pseudo-localization, and when do you use it? *Hint:* Transform source strings into accented, padded, bracketed text to reveal hard-coded strings and layout overflow before translation. *Follow-up:* What would the pseudo-locale have caught in a real app?
5. How can message interpolation lead to XSS (chapter 22)? *Hint:* If a formatted message is assigned to innerHTML, interpolated user text becomes markup, so escape values or render them as text. *Follow-up:* Where is the safest place to escape?
6. How does locale negotiation work? *Hint:* Match the user's preferred languages to supported locales, with a fallback chain and an explicit saved user override. *Follow-up:* What if the saved preference is not supported?
7. How do you format numbers and dates correctly per locale? *Hint:* Use Intl.NumberFormat and Intl.DateTimeFormat with the locale and explicit options, never manual separators. *Follow-up:* How do you test across locales in CI?
8. How do you split catalogs and lazy-load locales? *Hint:* Split by locale and by feature, load the active locale first, and cache catalogs with content hashes. *Follow-up:* How do you keep catalogs and code in sync?

## Red flags

- Building sentences by concatenating translated fragments
- Hard-coding English plural rules such as appending an s
- Inserting interpolated values into HTML without escaping them
- Formatting numbers, dates and currencies by hand instead of with Intl
- Shipping every locale in the main bundle

## Challenges

1. **`formatIcu`**: format nested `select` and `plural` messages, such as a gender choice wrapping a count.
2. **`pseudoLocalize`**: pad and bracket a string to expose hard-coded text and overflow.

```bash
npx vitest run --config vitest.challenges.config.ts 34-icu-messages
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/34-icu-messages).

## Go further

- [Chapter 22](../22-xss-safe-html/) (XSS and safe HTML): why interpolation is a sink
- [Chapter 35](../35-rtl-reflow-layout/) (RTL and reflow layout): mirrored layout and font swaps per locale
- [Chapter 17](../17-code-splitting/) (code splitting): lazy-loading catalogs per locale
- [Chapter 18](../18-images-and-cls/) (images and CLS): text expansion that shifts layout
