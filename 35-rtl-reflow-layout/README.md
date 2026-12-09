# 35 · RTL Reflow & Layout

> dir=rtl logical vs physical bug counts.

## The problem

Physical `left`/`marginLeft` lie under `dir=rtl`; logical properties mirror correctly.

## How it works

![Diagram](../assets/35-rtl-reflow-layout.svg)

ReflowModel audits physical-only boxes as bugs under RTL and mirrors logical inset.

## The code

- [`createReflowModel`](rtl-reflow-layout.ts)

## Run it

```bash
npx tsx 35-rtl-reflow-layout/demo.ts
npx vitest run 35-rtl-reflow-layout
```

<!-- demo-output:start -->
```text
SIMULATION: LTR→RTL — physical bugs vs logical props
[1/3] Audit under RTL
metric                      value
--------------------------  -----
physical bugs               2    
logical ok                  3    
reflow cost (5 boxes, rtl)  10   
[2/3] Mirror sample
box               dir  inlineStart  bug  
----------------  ---  -----------  -----
physical left:16  ltr  16           false
physical left:16  rtl  16           true 
logical start:16  rtl  984          false
[3/3] What the numbers mean
  Physical left/right lie in RTL; logical inset/margin mirror correctly.

RESULT: physical bugs 2; logical ok 3.
        Prefer logical CSS properties for RTL-safe layout.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Logical CSS properties.
2. Numbers/dates locale.
3. Font loading per script.
4. Screenshot testing RTL.
5. Physical vs logical bugs.
6. Bidirectional text.
7. Reflow cost of locale switch.
8. Component library RTL support.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Bidi plaintext reorder.
2. CLS on locale font swap.

```bash
npx vitest run --config vitest.challenges.config.ts 35-rtl-reflow-layout
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
