# 34 · ICU Messages

> ICU-like plural/select; safe interpolation.

## The problem

String concat breaks plurals across locales and opens XSS sinks.

## How it works

![Diagram](../assets/34-icu-messages.svg)

Catalog formatter picks plural categories (EN/PL) and HTML-escapes interpolations.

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

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Why concat fails i18n.
2. ICU vs Fluent.
3. Bundling catalogs.
4. Pseudo-localization.
5. XSS via interpolation (22).
6. Locale negotiation.
7. Number/date formatting.
8. Split catalogs / lazy locales.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Nested select+plural.
2. Pseudo-localization.

```bash
npx vitest run --config vitest.challenges.config.ts 34-icu-messages
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
