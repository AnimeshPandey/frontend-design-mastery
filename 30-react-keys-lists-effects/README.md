# 30 · React Keys, Lists & Effects

> Index keys swap state; effect cleanup. (No react package.)

## The problem

Index keys attach local state to positions; missing effect cleanup leaks listeners.

## How it works

![Diagram](../assets/30-react-keys-lists-effects.svg)

reconcileList(index|stable) counts swaps; effect models show cleanup vs leak.

## The code

- [`reconcileList`](react-keys-lists-effects.ts), [`createEffectModel`](react-keys-lists-effects.ts)

## Run it

```bash
npx tsx 30-react-keys-lists-effects/demo.ts
npx vitest run 30-react-keys-lists-effects
```

<!-- demo-output:start -->
```text
SIMULATION: index keys swap state; effect cleanup vs leak
[1/3] List identity
mode        swaps  rowA state
----------  -----  ----------
index keys  2      draft-c   
stable ids  0      draft-a   
[2/3] Effects
effect              listeners after 5 runs  after unmount
------------------  ----------------------  -------------
leaky (no cleanup)  5                       5            
cleanup model       5                       0            
[3/3] What the numbers mean
  Index keys attach local state to positions; stable ids follow rows.

RESULT: index swaps 2; stable swaps 0; leak listeners 5; clean after unmount 0.
        Bad keys swap drafts; missing effect cleanup grows listeners.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Why are index keys dangerous?
2. Stable id strategies.
3. useEffect cleanup rules.
4. Strict Mode double-invoke.
5. deps array pitfalls.
6. Layout vs paint effects.
7. List virtualization + keys (11).
8. Measuring listener growth (19).

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Exhaustive-deps checker.
2. Layout vs effect phase ordering.

```bash
npx vitest run --config vitest.challenges.config.ts 30-react-keys-lists-effects
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
