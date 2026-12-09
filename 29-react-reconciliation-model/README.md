# 29 · React Reconciliation Model

> VDOM diff counters — same props → 0 child work. (No react package.)

## The problem

Without a mental model of bailout, teams over-memoize or re-render whole trees.

## How it works

![Diagram](../assets/29-react-reconciliation-model.svg)

Pure reconciler: shallow props equal ⇒ bailout and zero child work; prop change walks children.

## The code

- [`createReconciler`](react-reconciliation-model.ts), [`h`](react-reconciliation-model.ts)

## Run it

```bash
npx tsx 29-react-reconciliation-model/demo.ts
npx vitest run 29-react-reconciliation-model
```

<!-- demo-output:start -->
```text
SIMULATION: VDOM reconciler — same props bailout vs prop change
[1/3] Diff counters
render       childWork  bailouts  commits
-----------  ---------  --------  -------
initial      3          0         4      
same props   0          1         0      
prop change  3          3         1      
[2/3] What changed
  Identical props bail out — zero child work on the second pass.
  A prop change commits and walks children again.
[3/3] What the numbers mean
  Memo/bailout is why pure props protect subtrees.

RESULT: same props → 0 child work; prop change → 3 child work.
        VDOM model: same props ⇒ 0 child work.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. When does React re-render a child?
2. memo/bailout.
3. Keys vs reconciliation.
4. Render phase purity.
5. Commit side effects.
6. Why index keys break state.
7. Concurrent interruption (31).
8. Measuring re-renders.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Keyed list moves.
2. Custom memo comparator.

```bash
npx vitest run --config vitest.challenges.config.ts 29-react-reconciliation-model
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
