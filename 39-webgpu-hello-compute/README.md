# 39 · WebGPU Hello Compute

> CPU vs fake GPU dispatch; adapter fallback.

## The problem

GPU helps large numeric work but needs feature detection and a CPU fallback.

## How it works

![Diagram](../assets/39-webgpu-hello-compute.svg)

WebGpuModel times CPU vs fake GPU sum; unavailable adapter → fallback-cpu.

## The code

- [`createWebGpuModel`](webgpu-hello-compute.ts)

## Run it

```bash
npx tsx 39-webgpu-hello-compute/demo.ts
npx vitest run 39-webgpu-hello-compute
```

<!-- demo-output:start -->
```text
SIMULATION: sum 10M floats — CPU vs fake GPU; adapter fallback
[1/3] Paths
path          elapsedMs  sum     
------------  ---------  --------
cpu           200        45000000
gpu           10         45000000
fallback-cpu  200        45000000
[2/3] What changed
  GPU model pays upload + fast kernel; CPU scales with throughput.
  Missing adapter falls back to CPU without throwing.
[3/3] What the numbers mean
  Feature-detect adapters; GPU is not free (upload/memory limits).

RESULT: CPU 200ms vs GPU 10ms; fallback=fallback-cpu.
        Fake WebGPU dispatch beats CPU when the adapter exists.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Feature detection.
2. Memory limits.
3. Security.
4. Why most UI stays DOM/canvas2d.
5. Upload vs kernel cost.
6. When GPU doesn’t help.
7. Fallback UX.
8. Measuring GPU wins.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Buffer upload budget.
2. Feature detect chain.

```bash
npx vitest run --config vitest.challenges.config.ts 39-webgpu-hello-compute
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
