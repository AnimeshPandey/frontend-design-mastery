# 18 · Images & CLS

> Level: L3 · Part 4 · Builds on: 03

> Reserve width/height so image load contributes CLS 0.

## The problem

An unsized hero loads and shoves the page down, which counts as Cumulative Layout Shift. Reserving the **aspect box** (`width`/`height` or CSS aspect-ratio) means the load paints pixels without moving neighbors.

Late banners, ads and web fonts shift layout in the same way, so image dimensions are the first fix and not the only one.

## How it works

![Diagram](../assets/18-images-and-cls.svg)

- `layoutShiftScore` ≈ impact × distance (simplified).
- `ImageSlot` with reserved size keeps the box stable on `load`.
- Unsized 0×0 → natural size produces CLS > 0.

The chapter's score multiplies the fraction of the viewport that moved by the distance it moved, then sums the shifts. A slot with reserved width and height has its final box before the bytes arrive, so the load event moves nothing.

## The code

- [`layoutShiftScore`](images-and-cls.ts)
- [`createImageSlot`](images-and-cls.ts)

## Run it

```bash
npx tsx 18-images-and-cls/demo.ts
npx vitest run 18-images-and-cls
```

<!-- demo-output:start -->
```text
SIMULATION: hero image load — unsized vs width/height reserved
[1/3] Layout shift on load
strategy         reserved  box after load  CLS contrib
---------------  --------  --------------  -----------
unsized          0×0       800×600         1.0000     
reserved aspect  400×300   400×300         0.0000     
[2/3] What changed
  Unsized slot jumped from 0×0 to natural size and shoved content.
  Reserved box already matched the final size — load painted pixels only.
[3/3] What the numbers mean
  CLS contribution is impact × distance; a reserved box scores 0.

RESULT: unsized CLS 1.0000; reserved CLS 0.0000.
        Width/height reserved → CLS 0 on load; unsized heroes shift the page.
```
<!-- demo-output:end -->

## Trade-offs

| | Reserved box | Unsized |
|---|---|---|
| CLS | 0 on load | Often large |
| Markup | Need dims or aspect-ratio | "Simple" |
| LCP | Still optimize priority | Heroes hurt both CLS and UX |

Reserving space costs a little markup and a decision about aspect ratio, but it is the cheapest CLS fix there is. LCP is a separate problem: the hero still needs high fetch priority, the right size and no lazy loading.

**Model limits:** a simplified score of impact times distance, summed over the trace; it omits session windows, shifts excluded because they follow input, and font-swap shifts.

## How it's done in production

- web.dev CLS
- HTML width/height attributes history
- Don't `loading=lazy` your LCP image
- web.dev [Cumulative Layout Shift](https://web.dev/articles/cls): definition, thresholds and the score formula
- web.dev [Optimize CLS](https://web.dev/articles/optimize-cls): images, ads, fonts and dynamic content fixes
- web.dev [Browser-level image lazy-loading](https://web.dev/articles/browser-level-image-lazy-loading): and why not to apply it to the LCP image
- MDN [Responsive images](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images): `srcset`, `sizes` and `picture`

## Interview angle

1. How do you stop images from causing layout shift? *Hint:* Reserve each image's box with width and height attributes or aspect-ratio, so the browser knows the size before bytes arrive. *Follow-up:* What about ads and embeds whose size is unknown?
2. What loading strategy should the LCP image use? *Hint:* Do not lazy-load it, give it fetchpriority high, size it with srcset and consider a preload when discovery is late. *Follow-up:* When is a preload hint harmful?
3. How do srcset and sizes work together, with an example? *Hint:* srcset lists candidate widths and sizes states the slot's layout width, so the browser picks the smallest adequate file for the device pixel ratio. *Follow-up:* What happens if sizes is omitted?
4. How do you negotiate AVIF or WebP formats? *Hint:* Offer sources in a picture element or negotiate through the Accept header, and keep a JPEG fallback. *Follow-up:* How do you keep the CDN cache from fragmenting?
5. How can a low-quality image placeholder avoid layout shift? *Hint:* Render the blurred placeholder inside the same reserved box and swap the source, so no dimension changes on load. *Follow-up:* How do you avoid a placeholder that costs more than it saves?
6. Is a CSS background image or an img element better for LCP? *Hint:* An img is found by the preload scanner and carries an intrinsic size, while CSS backgrounds are discovered late and are harder to prioritise. *Follow-up:* How does image-set change that answer?
7. When would you use the picture element for art direction? *Hint:* Use picture with media-conditioned sources when the crop or composition changes by viewport, not just the resolution. *Follow-up:* What does the browser do if no source matches?
8. How do you verify CLS in field data? *Hint:* Collect CLS with the web-vitals library or CrUX and attribute shifts to elements, since lab runs miss late content. *Follow-up:* Which element does the layout-shift attribution point to?

## Red flags

- Heroes without dimensions
- Lazy-loading the LCP image
- Injecting banners above content late
- Celebrating lab scores only

## Challenges

1. **`pickSrcSet`**: choose the smallest candidate that satisfies the slot width at a given device pixel ratio.
2. **`createLqipSlot`**: a blur-up placeholder that swaps to the full image without shifting layout.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/18-images-and-cls).

## Go further

- Chapter 20 web vitals
- CrUX field CLS
