# 39 · WebGPU Hello Compute

> Level: L4 · Part 11 · Builds on: 27

> CPU vs fake GPU dispatch; adapter fallback.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/39-webgpu-hello-compute/). Bug cases on this topic: [transform/opacity vs layout properties](https://frontendcasebook.com/css-transition-gpu/).
<!-- casebook:end -->

## The problem

Some UI work, such as processing large numeric arrays, can run faster on the GPU than the CPU, and WebGPU exposes that to the web. It is not a free speed-up: the page must feature-detect an adapter, copy data into GPU buffers, and cope with devices that have no adapter at all. For most interface work the DOM and 2D canvas remain the right tools.

## How it works

![Diagram: CPU, then GPU, then fallback](diagram.svg)

`createWebGpuModel()` has an adapter status, `available` or `unavailable`, and three ways to sum a `Float64Array`: `sumCpu` returns `{ path: 'cpu', elapsedMs, sum }`, `sumGpu` models an upload plus a fast kernel, and `sumAuto` picks the GPU when an adapter exists and otherwise returns `fallback-cpu`. The elapsed times are model constants, not benchmarks, which keeps the output deterministic. In the demo, summing ten million floats gives 45,000,000 either way, at 200 ms on the CPU model and 10 ms on the GPU model, and with no adapter the call falls back to the CPU without throwing.

The third comparison is about precision, which the timings above leave out. WGSL, the WebGPU shading language, computes at run time in 32-bit floats and 32-bit integers, plus optional 16-bit floats, with no 64-bit number types. `sumErrors` adds 1,000,000 whole-cent prices, an exact total of $49,975,805.13, five ways and reports how far each lands from the integer sum. One f32 running total, what a single GPU thread or a naive kernel does, was off by $213.13. An f32 keeps 24 significant bits, so the gap between neighbouring values grows with the total: wider than a cent past $131,072 and $2 past 2^24, and each addition rounds to the nearest value that fits. A pairwise reduction, the tree a GPU reduction shader typically builds, was off by $2.87, and a Kahan compensated loop in f32 by $1.13; at this size f32 values are 4 apart, so the nearest f32 to the exact total is already $1.13 off, where Kahan landed. Whole cents in a u32 were exact until the total passed $42,949,672.95, then wrapped and came out $42,949,672.96 short. An f64 running total, a JavaScript number, was off by about a millionth of a dollar.

## The code

- [`createWebGpuModel`](webgpu-hello-compute.ts)

## Run it

```bash
npx tsx chapters/part-11/39-webgpu-hello-compute/demo.ts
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
[3/3] Summing 1,000,000 prices (exact total $49975805.13): error by number type and reduction
sum                                             error
----------------------------------------------  ------------
f32, one running total                          $213.13
f32, pairwise tree, as a reduction shader sums  $2.87
f32, Kahan compensated loop                     $1.13
u32 whole cents                                 $42949672.96
f64 (a JavaScript number), one running total    $1.2e-6

RESULT: CPU 200ms vs GPU 10ms; fallback=fallback-cpu.
        Fake WebGPU dispatch beats CPU when the adapter exists.
        $49975805.13 in prices: an f32 running total was off by $213.13, a pairwise f32 reduction $2.87, Kahan in f32 $1.13; u32 cents wrapped, off by $42949672.96; f64 $1.2e-6.
```
<!-- demo-output:end -->

## Trade-offs

GPU compute pays off for large, parallel, uniform work where the upload cost is small next to the kernel. For small arrays or frequent round trips to JavaScript, the copy and synchronization overhead erases the gain, and in branching logic GPU threads sit idle while others in their group take a different branch. WebGPU also has limited availability, memory limits and its own security surface, so any use needs a CPU fallback and a measured benefit before it justifies the complexity.

Check the number type before the speed-up: a GPU sum that is fast and wrong by $213 is not a win. Reduce pairwise, compensate where it matters, split totals that can overflow 32 bits, or finish the last step in f64 on the CPU.

**Model limits:** elapsed times are model constants, not measurements; it omits buffer mapping and readback cost and shader compilation. The precision comparison emulates f32 with `Math.fround` on the CPU; real GPUs may fuse operations or reduce in a different order, so their exact error differs.

## How it's done in production

- MDN [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API): adapters, devices, buffers and pipelines
- W3C [WebGPU](https://www.w3.org/TR/webgpu/): the specification, including limits and error handling
- Chrome for Developers [WebGPU](https://developer.chrome.com/docs/web-platform/webgpu): Chrome's WebGPU guides and per-release notes, including getting started with GPU compute
- MDN [`GPU.requestAdapter()`](https://developer.mozilla.org/en-US/docs/Web/API/GPU/requestAdapter): the call that returns null when no adapter exists
- [WebGPU Fundamentals](https://webgpufundamentals.org/): a worked introduction to compute shaders

## Interview angle

1. How do you feature-detect WebGPU and choose a path? *Hint:* Check `navigator.gpu`, request an adapter and a device, and fall back to the CPU when any step fails, as `sumAuto` does for a missing adapter (challenge 2 builds the chain). *Follow-up:* What do you do when `requestAdapter` returns null?
2. When does the GPU not help? *Hint:* Small arrays and work that bounces results back to JavaScript lose to the copy and synchronization cost, and branch-heavy code leaves GPU threads idle (challenge 1 budgets the upload). *Follow-up:* How would you detect a slow path at runtime?
3. What precision do you get from WebGPU compute? *Hint:* WGSL computes in 32-bit floats and integers, with no 64-bit number types at run time: one f32 running total of 1,000,000 prices was off by $213.13. *Follow-up:* Which values can f32 represent exactly?
4. Why is a GPU reduction more accurate than a loop? *Hint:* A GPU reduction shader typically adds in pairs, level by level, so values of similar size meet: $2.87 of error against $213.13 for the running total. *Follow-up:* What does Kahan summation add?
5. Why not keep money as integer cents on the GPU? *Hint:* A u32 holds up to $42,949,672.95 in cents; the $49,975,805.13 total wrapped around. *Follow-up:* How would you split the sum to avoid overflow?
6. What memory limits apply to GPU buffers? *Hint:* Devices expose limits on buffer sizes and bindings, so chunk large data and read the limits rather than assume desktop memory. *Follow-up:* How would you split a 2 GB dataset?
7. How do you compare upload cost with kernel cost? *Hint:* Time them separately; the demo's 10 ms GPU path includes a 5 ms upload, and a speed-up exists only while kernel savings beat the copy. *Follow-up:* Which cost grows faster with data size?
8. How do you measure a GPU win honestly? *Hint:* Benchmark on real devices with warm-up runs and realistic sizes, report medians, and compare results with an f64 reference, not only times. *Follow-up:* Why are the demo's timings not a benchmark?

## Red flags

- Assuming navigator.gpu exists instead of feature-detecting and falling back
- Uploading large buffers on every frame instead of reusing them
- Using the GPU for small work where upload cost dominates, or branchy work that leaves GPU threads idle
- Reading results back every frame, which waits each time for the GPU to finish that work
- Treating a model or microbenchmark number as a production guarantee

## Challenges

1. **`createUploadBudget`**: `upload(bytes)` rejects a buffer larger than `maxBytes`.
2. **`detectWebGpu`**: walk the adapter, device and queue chain, and return `path: 'cpu'` when `navigator.gpu` is missing.

```bash
npx vitest run --config vitest.challenges.config.ts 39-webgpu-hello-compute
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-11/39-webgpu-hello-compute).

## Go further

- [Chapter 27](../../part-06/27-web-workers/) (web workers): the CPU alternative for heavy compute
- [Chapter 05](../../part-01/05-long-tasks-and-yield/) (long tasks and yield): when chunking is enough
- [Chapter 38](../38-canvas-virtual-grid/) (canvas virtual grid): drawing large grids without one node per cell
- [Chapter 20](../../part-04/20-web-vitals/) (web vitals): judging whether compute changes the metrics users feel
