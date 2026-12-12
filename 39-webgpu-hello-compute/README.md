# 39 · WebGPU Hello Compute

> Level: L4 · Part 11 · Builds on: 27

> CPU vs fake GPU dispatch; adapter fallback.

## The problem

Some UI work, such as processing large numeric arrays, can run faster on the GPU than the CPU, and WebGPU exposes that to the web. It is not a free speed-up: the page must feature-detect an adapter, copy data into GPU buffers, and cope with devices that have no adapter at all. For most interface work the DOM and 2D canvas remain the right tools.

## How it works

![Diagram](../assets/39-webgpu-hello-compute.svg)

`createWebGpuModel()` has an adapter status, `available` or `unavailable`, and three ways to sum a `Float64Array`: `sumCpu` returns `{ path: 'cpu', elapsedMs, sum }`, `sumGpu` models an upload plus a fast kernel, and `sumAuto` picks the GPU when an adapter exists and otherwise returns `fallback-cpu`. The elapsed times are model constants, not benchmarks, which keeps the output deterministic. In the demo, summing ten million floats gives 45,000,000 either way, at 200 ms on the CPU model and 10 ms on the GPU model, and with no adapter the call falls back to the CPU without throwing.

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

GPU compute pays off for large, parallel, uniform work where the upload cost is small next to the kernel. For small arrays, branching logic or frequent round trips to JavaScript, the copy and synchronization overhead erases the gain. WebGPU also has limited availability, memory limits and its own security surface, so any use needs a CPU fallback and a measured benefit before it justifies the complexity.

**Model limits:** elapsed times are model constants, not measurements; it omits buffer mapping and readback cost, shader compilation and the precision of 32-bit GPU floats.

## How it's done in production

- MDN [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API): adapters, devices, buffers and pipelines
- W3C [WebGPU](https://www.w3.org/TR/webgpu/): the specification, including limits and error handling
- Chrome for Developers [WebGPU](https://developer.chrome.com/docs/web-platform/webgpu): availability and getting started
- MDN [`GPU.requestAdapter()`](https://developer.mozilla.org/en-US/docs/Web/API/GPU/requestAdapter): the call that returns null when no adapter exists
- [WebGPU Fundamentals](https://webgpufundamentals.org/): a worked introduction to compute shaders

## Interview angle

1. How do you feature-detect WebGPU and choose a path? *Hint:* Check navigator.gpu, request an adapter and device, and fall back to a CPU path when any step is missing, as sumAuto does. *Follow-up:* What do you do when requestAdapter returns null?
2. What memory limits apply to GPU buffers? *Hint:* Devices expose limits on buffer sizes and bindings, so chunk large data and check the limits instead of assuming desktop-class memory. *Follow-up:* How would you split a 2 GB dataset?
3. What are the security considerations of exposing the GPU to web pages? *Hint:* GPU access widens the attack surface and fingerprinting, so browsers gate it behind validation, isolation and permission-like policies. *Follow-up:* What would you restrict for untrusted content?
4. Why does most UI work stay on the DOM or 2D canvas? *Hint:* UI is dominated by layout, text and small updates that the DOM and 2D canvas already handle, while the GPU needs large uniform parallel work. *Follow-up:* What would change your mind for a charting library?
5. How do you compare upload cost with kernel cost? *Hint:* Time the upload and the kernel separately; a speed-up exists only when kernel savings exceed the copy cost. *Follow-up:* Which cost dominates for ten million floats?
6. When does the GPU not help? *Hint:* Small arrays, branch-heavy code and workloads that bounce results back to JavaScript often lose to the CPU. *Follow-up:* How would you detect a slow path at runtime?
7. What should the fallback experience be? *Hint:* Offer the same result on the CPU, possibly slower, and avoid blocking the UI while it runs. *Follow-up:* How do you tell the user it is slower?
8. How do you measure a GPU win honestly? *Hint:* Benchmark on real devices with warm-up runs and realistic sizes, report medians, and remember the demo's numbers are model constants. *Follow-up:* Why are model constants not a benchmark?

## Red flags

- Assuming navigator.gpu exists instead of feature-detecting and falling back
- Uploading large buffers on every frame instead of reusing them
- Using the GPU for small or branchy work where upload cost dominates
- Reading results back every frame, which stalls the pipeline
- Treating a model or microbenchmark number as a production guarantee

## Challenges

1. **`createUploadBudget`**: `upload(bytes)` rejects a buffer larger than `maxBytes`.
2. **`detectWebGpu`**: walk the adapter, device and queue chain, and return `path: 'cpu'` when `navigator.gpu` is missing.

```bash
npx vitest run --config vitest.challenges.config.ts 39-webgpu-hello-compute
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/39-webgpu-hello-compute).

## Go further

- [Chapter 27](../27-web-workers/) (web workers): the CPU alternative for heavy compute
- [Chapter 05](../05-long-tasks-and-yield/) (long tasks and yield): when chunking is enough
- [Chapter 38](../38-canvas-virtual-grid/) (canvas virtual grid): drawing large grids without one node per cell
- [Chapter 20](../20-web-vitals/) (web vitals): judging whether compute changes the metrics users feel
