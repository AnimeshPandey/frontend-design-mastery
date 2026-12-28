# 173 · Money In the Browser

> Level: L5 · Part 9 · Builds on: 34

## The problem

Meera's shop sells in forint. The checkout turns "1500" into minor units with the number of decimals that `Intl.NumberFormat` reports for HUF, and sends the result to the payment system. On 28 December 2026 Chromium 159 reported 0 decimals for HUF and Firefox 159 reported 2. The same order leaves one browser as 1500 and the other as 150000.

Money code fails quietly in smaller ways too. Three people split 100.00 and the shares add up to 99.99. A German customer types `1.50` and the form reads one hundred and fifty.

## How it works

![Diagram: typed text, then minor units, then split](diagram.svg)

Hold an amount as a whole number of the smallest unit, in a `bigint`. A `Number` is a binary fraction, so `19.99 * 100` is `1998.9999999999998`, and integers above `9007199254740991` stop being exact. `toMinorUnits` reads decimal text straight into a `bigint`, and `toDecimalString` writes it back.

How many minor units a currency has is data, and sources differ. The ISO 4217 list published on 17 September 2026 gives HUF, IDR and COP two decimals. ECMAScript leaves the count used for formatting to the implementation. Payment providers keep their own tables: Adyen lists IDR with 0 and CLP with 2, and marks both as different from the standard, and Stripe asks for ISK and UGX as two-decimal values that end in `00`. So pass in the table of the system that receives the number. `digitsFor` throws for a currency it does not know.

`formatMoney` lets `Intl` place the symbol and the separators, fixes the number of decimals from your table, and passes a string, which `format` reads exactly.

`parseTyped` goes the other way. It asks `formatToParts` what the locale uses for grouping and decimals, maps local digits to ASCII, and accepts a group separator only where the locale would put one. Anything else returns `undefined`.

`allocate` splits by weights. It gives each share its whole part, then hands the units left over to the largest remainders. The shares always add up to the total, and each is less than one unit from its exact value.

`applyRate` multiplies by a fraction and rounds once, with ties going away from zero (`halfUp`) or to the even neighbour (`halfEven`). Which rule applies, and whether tax is rounded per line or on the total, is decided by your accounting and tax rules. Write it down once and use it everywhere.

## The code

- [`toMinorUnits` and `toDecimalString`](money-in-the-browser.ts): text and `bigint`, with no `Number` between
- [`formatMoney`](money-in-the-browser.ts): display
- [`parseTyped`](money-in-the-browser.ts): typed input
- [`allocate`](money-in-the-browser.ts): splits that add up
- [`applyRate`](money-in-the-browser.ts): rates with a named rounding rule

## Run it

```bash
npx tsx chapters/part-09/173-money-in-the-browser/demo.ts
npx vitest run 173-money
```

<!-- demo-output:start -->
```text
MODEL: Money In the Browser
[1/4] A Number is a binary fraction
expression                value              
------------------------  -------------------
0.1 + 0.2                 0.30000000000000004
19.99 * 100               1998.9999999999998 
(1.005).toFixed(2)        1.00               
toMinorUnits("19.99", 2)  1999               
[2/4] Split 100.00 between three people
method            shares               total 
----------------  -------------------  ------
round each share  33.33, 33.33, 33.33  99.99 
allocate          33.34, 33.33, 33.33  100.00
[3/4] The same typed text in two locales
typed     en-US    de-DE  
--------  -------  -------
1,500     1500.00  refused
1.500     refused  1500.00
1.500,75  refused  1500.75
1.50      1.50     refused
[4/4] 1500 forint sent as minor units, with digits from two places
digits taken from  amount sent
-----------------  -----------
ISO 4217 (2)       150000     
the formatter (0)  1500       

RESULT: three rounded shares add up to 99.99; allocate adds up to 100.00.
        the two sources of digits for HUF differ by a factor of 100.
```
<!-- demo-output:end -->

## Trade-offs

Integers in minor units are exact and quick, and every boundary then has to know the unit: a field named `amount` that holds cents will one day be read as dollars, so name it or send the currency and unit with it. Decimal strings in JSON are harder to misread and need parsing on both sides. whole numbers in JSON are only sure to agree between implementations up to `2**53 - 1`, and `JSON.stringify` throws on a `bigint`, so convert on purpose.

`toFixed` and `Intl` do not round alike. `(1.005).toFixed(2)` rounds the binary value, which is just below 1.005, and gives `"1.00"`. `Intl.NumberFormat` starts from the shortest decimal text of the same `Number`, `"1.005"`, and gives `1.01`. Round on integers first, then format.

A strict parser refuses input a person thinks is fine. Show what you read back next to the field, and say which format you expect. A plain text input with `inputmode="decimal"` keeps the typed text for you to judge.

**Model limits:** one currency per amount, no exchange rates, no cash rounding to coins, no compound interest, and a digit table of eight entries for the demo. Negative amounts are read only with a leading minus sign, not the accounting style in brackets.

## How it's done in production

Checked on 28 December 2026.

- SIX, [ISO 4217 current currency list](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml): the minor units in the standard
- Stripe, [Supported currencies](https://docs.stripe.com/currencies): amounts in minor units, and the special cases for ISK, HUF, TWD and UGX
- Adyen, [Currency codes and minor units](https://docs.adyen.com/development-resources/currency-codes): a second table that differs from the standard
- ECMAScript Internationalization API, [`CurrencyDigits`](https://tc39.es/ecma402/#sec-currencydigits): formatting digits are implementation-defined
- MDN, [`Intl.NumberFormat.prototype.format`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/format): exact formatting of strings
- MDN, [`Number.prototype.toFixed`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/toFixed): rounding of the stored binary value
- IETF, [RFC 8259, section 6](https://www.rfc-editor.org/rfc/rfc8259#section-6): which integers JSON implementations agree on

## Interview angle

1. Why not store prices as `Number`? *Hint:* What binary fractions can hold. *Follow-up:* What is exact, and up to what size?
2. How many decimal places does a currency have, and who says? *Hint:* The standard, the provider and the formatter may differ. *Follow-up:* Where does your table live, and who updates it?
3. Split a bill of 100.00 three ways. *Hint:* The shares must add up. *Follow-up:* Who gets the extra unit, and is that fair over many bills?
4. A user in Germany types `1.50`. What do you store? *Hint:* The point groups thousands there. *Follow-up:* What do you show them?
5. Should tax be rounded per line or on the total? *Hint:* The two can differ by a unit. *Follow-up:* What happens on a partial refund?
6. How does an amount travel in an API? *Hint:* Currency, unit and type, all explicit. *Follow-up:* What breaks above `2**53`?
7. The client and the server disagree by one cent. How do you find why? *Hint:* Who rounds, when, and with which rule. *Follow-up:* Which side should decide the price?
8. How would you test money code? *Hint:* Properties such as round trips and sums. *Follow-up:* Which locales and currencies are in the set, and why?

## Red flags

- `amount * 100` on a `Number`
- Taking minor units from `Intl` and sending them to a payment system
- Removing every comma and point from typed input, or calling `parseFloat` on it
- Rounding each share of a split and never checking the sum
- A price computed in the browser and trusted by the server

## Challenges

1. **`taxByLineAndByTotal`**: given line amounts and a rate as a numerator and denominator, return the tax rounded on each line and added, and the tax rounded once on the total, both with `halfUp`.
2. **`splitRefund`**: given what each person paid and an amount to refund, split the refund in the same proportion. Refuse a negative amount or more than was paid.

```bash
npx vitest run --config vitest.challenges.config.ts 173-money
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-09/173-money-in-the-browser).

## Go further

- [Chapter 34](../34-icu-messages/) (ICU messages): plurals and formatting per locale
- [Chapter 45](../../part-13/45-forms-and-validation/) (forms and validation): where typed input is checked
- [Chapter 114](../../part-23/114-agent-payments-and-mandates/) (agent payments): amounts that an agent is allowed to spend
