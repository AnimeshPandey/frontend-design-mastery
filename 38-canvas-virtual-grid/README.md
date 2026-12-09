# 38 · Canvas Virtual Grid

> 100k cells windowed draw/hit-test.

## The problem

100k DOM cells OOM; canvas can window draws and hit-test pixel → cell id.

## How it works

![Diagram](../assets/38-canvas-virtual-grid.svg)

windowGrid computes drawCalls for the viewport; hitTest maps coordinates to `row:col`.

## The code

- [`windowGrid`](canvas-virtual-grid.ts), [`hitTest`](canvas-virtual-grid.ts)

## Run it

```bash
npx tsx 38-canvas-virtual-grid/demo.ts
npx vitest run 38-canvas-virtual-grid
```

<!-- demo-output:start -->
```text
SIMULATION: 100k cells — DOM node cap vs windowed canvas draws
[1/3] Window
strategy                 nodes_or_draws
-----------------------  --------------
DOM all cells            100000        
canvas window drawCalls  324           
[2/3] Hit-test
  click (40,30) → id=101:5 row=101 col=5
  window rows [99,126) cols [4,16)
[3/3] What the numbers mean
  Canvas draws the viewport window; hit-test maps pixels back to cell ids.

RESULT: DOM 100000 vs canvas draws 324; hit 101:5.
        100k cells stay interactive without 100k DOM nodes.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. When canvas vs DOM.
2. Screen reader mirror.
3. DPI scaling.
4. vs virtual DOM grid (11).
5. Dirty rects.
6. Hit testing.
7. Pointer vs keyboard.
8. Memory of offscreen buffers.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Dirty rect redraw.
2. a11y mirror DOM.

```bash
npx vitest run --config vitest.challenges.config.ts 38-canvas-virtual-grid
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
