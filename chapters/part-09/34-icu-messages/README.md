# 34 · ICU Messages

> Level: L3 · Part 9 · Builds on: none

> ICU-like plural/select; safe interpolation.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/34-icu-messages/).
<!-- casebook:end -->

## The problem

Building a sentence by concatenating strings, such as the count plus the word items, works in English and fails elsewhere: Polish has one form for 1, another for 2 to 4, 22 to 24 and so on (but not 12 to 14), and a third for every other whole number; word order also changes between languages. Interpolating user text into a message is also an injection route when the result goes into HTML. A message format with plural and select rules, plus escaped interpolation, fixes both.

## How it works

![Diagram: ICU, then plural, then escape](diagram.svg)

A `Catalog` maps message keys to a string, a `PluralForms` object (`zero`, `one`, `two`, `few`, `many`, `other`) or a `SelectForms` object. The formatter picks the plural category for the locale and count, fills `{name}` placeholders such as `{count}` from the values passed in, and escapes interpolated values with `escapeHtml`, which reports how many characters it escaped. The demo prints English one and other forms and Polish one, few and many forms such as `3 elementy` and `5 elementów`, and shows that formatting `<img src=x onerror=alert(1)>` as a name is escaped instead of opening a sink.

The third comparison counts wrong plural forms. `wrongPlurals` asks each rule for the plural category of every count from 0 to 100 in English, French, Polish, Russian and Arabic and compares it with CLDR's answer from `Intl.PluralRules`; it assumes the catalog has the right text for every category, so a wrong category means wrong words on screen. The English rule, `n === 1 ? one : other`, was wrong for 300 of 505: every count but 1 in Polish and Russian, where integers take one, few or many and never other, 99 in Arabic, which has zero, one, two, few, many and other, and 0 in French, which takes the singular. Hand-written few and many rules for Polish and Russian brought it to 114, but forgot that 12 to 14 take many and that Russian 21, 31 and so on take one, so Russian alone kept 11 errors. This chapter's own `pickPlural` is right for Polish and applies the English rule to Russian, for 199 errors. `Intl.PluralRules` made none.

## The code

- [`formatMessage`](icu-messages.ts), [`escapeHtml`](icu-messages.ts)

## Run it

```bash
npx tsx chapters/part-09/34-icu-messages/demo.ts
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
[3/3] Plural category for counts 0 to 100: wrong picks per locale, against CLDR (Intl.PluralRules)
plural rule                                                en  fr  pl   ru   ar  wrong of 505
---------------------------------------------------------  --  --  ---  ---  --  ------------
n === 1 ? one : other, in every locale                     0   1   100  100  99  300
hand-written few/many for pl and ru, teens forgotten       0   1   3    11   99  114
this chapter's pickPlural: Polish rule, English elsewhere  0   1   0    100  98  199
Intl.PluralRules                                           0   0   0    0    0   0

RESULT: PL few(3)="3 elementy"; escaped=2 in safe hello.
        ICU-like plural/select + escaped interpolation.
        wrong plural forms for 0..100 in 5 locales: English rule 300; hand-written Slavic rules 114 (ru 11); one locale's rule reused elsewhere 199; Intl.PluralRules 0.
```
<!-- demo-output:end -->

## Trade-offs

ICU message syntax is the widely supported standard, so translators and tools understand it, but nested plural and select forms get hard to read and need review by speakers. Fluent handles grammar with more expressive messages and a smaller ecosystem. Shipping every locale in the bundle is simple but heavy, so load catalogs lazily per locale, and use pseudo-localization to find hard-coded strings and layout overflow before translations arrive.

The syntax this chapter imitates, and challenge 1 parses, is ICU MessageFormat, now also called MessageFormat 1 (MF1). Unicode has since published MessageFormat 2 (MF2) as part 9 of the CLDR specification (UTS #35, formerly LDML), with a new syntax, explicit selectors and functions, and a stability policy for its syntax and its stable functions (the date, time and unit functions are still drafts). A built-in `Intl.MessageFormat` for it is still a Stage 1 proposal at TC39, so no browser ships one. For a new product, the `messageformat` package implements MessageFormat 2 in JavaScript and can polyfill the proposed API; for an existing ICU catalog, keep the MF1 strings and compile them to MF2 with `@messageformat/icu-messageformat-1` when you move, so translators are not asked to rewrite everything at once.

Never write plural rules by hand: the browser ships CLDR's rules in `Intl.PluralRules`, for cardinals and ordinals, and a message format library uses them. Catalogs must then provide every category the locale uses, which a translation tool can check.

**Model limits:** a Polish plural rule with the English one for every other locale, and `{name}` placeholders; it omits ICU's `#`, nested select and plural messages, ordinal rules, number and date formatting, and loading catalogs per locale. The plural comparison checks whole numbers from 0 to 100 only; fractions and large numbers have rules of their own (Polish uses other for fractions, French many for millions).

## How it's done in production

- ICU [Formatting messages](https://unicode-org.github.io/icu/userguide/format_parse/messages/): the plural and select syntax this chapter models
- FormatJS [`intl-messageformat`](https://formatjs.github.io/docs/intl-messageformat/): an ICU formatter for JavaScript
- MDN [`Intl.PluralRules`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/PluralRules): the platform's plural category selector
- CLDR [Plural rules](https://cldr.unicode.org/index/cldr-spec/plural-rules): where the one, few and many categories are defined
- [Project Fluent](https://projectfluent.org/): the alternative message format with richer grammar
- [Unicode MessageFormat 2](https://messageformat.unicode.org/) and [CLDR spec part 9: MessageFormat](https://unicode.org/reports/tr35/tr35-messageFormat.html): the successor syntax and its specification
- [TC39 proposal: Intl.MessageFormat](https://github.com/tc39/proposal-intl-messageformat): the built-in API, still at Stage 1
- [messageformat](https://github.com/messageformat/messageformat): a JavaScript implementation of MessageFormat 2, plus a compiler from MF1

## Interview angle

1. Why does string concatenation fail for internationalization? *Hint:* Word order, gender and plural forms differ by language, so a translatable unit must be a whole sentence with placeholders. *Follow-up:* How do you handle a sentence with two plurals (challenge 1)?
2. What goes wrong with `count === 1 ? singular : plural`? *Hint:* It picked the wrong plural form for 300 of 505 counts across 5 locales: every count but 1 in Polish and Russian, and 99 in Arabic. *Follow-up:* What does French do with 0?
3. Why not hand-write the rules for the languages you support? *Hint:* The Slavic rules forgot the 12 to 14 exception and Russian 21, 31 and so on, leaving 114 errors; `Intl.PluralRules` made none. *Follow-up:* How would you catch these in a test?
4. How do ICU MessageFormat and Fluent compare? *Hint:* ICU is the common standard with plural and select syntax, and MessageFormat 2 is its successor; Fluent allows richer grammar per message but has a smaller ecosystem. *Follow-up:* When would you choose Fluent?
5. How can message interpolation lead to XSS (chapter 22)? *Hint:* If a formatted message reaches `innerHTML`, interpolated text becomes markup; the formatter escaped 2 characters in the demo's hostile name. *Follow-up:* Where is the safest place to escape?
6. What is pseudo-localization, and when do you use it? *Hint:* Accented, padded, bracketed source strings reveal hard-coded text and layout overflow before translations arrive (challenge 2). *Follow-up:* What would it catch in your app?
7. How do locale negotiation and catalog loading fit together? *Hint:* Match the user's preferred languages to supported locales with a fallback chain, then load that locale's catalog on demand, split by feature. *Follow-up:* What do you show while a catalog loads?
8. How do you format numbers and dates per locale? *Hint:* With `Intl.NumberFormat` and `Intl.DateTimeFormat` and explicit options, never manual separators. *Follow-up:* How do you test across locales in CI?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-09/34-icu-messages).

## Go further

- [Chapter 22](../../part-05/22-xss-safe-html/) (XSS and safe HTML): why interpolation is a sink
- [Chapter 35](../35-rtl-reflow-layout/) (RTL and reflow layout): mirrored layout and font swaps per locale
- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): lazy chunks, the way to load a catalog per locale
- [Chapter 18](../../part-04/18-images-and-cls/) (images and CLS): how layout shift is scored, font swaps included
