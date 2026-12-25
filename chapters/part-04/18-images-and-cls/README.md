# 18 · Images & CLS

> Level: L3 · Part 4 · Builds on: 03

> Reserve width/height so image load contributes CLS 0.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/18-images-and-cls/). Bug cases on this topic: [aspect-ratio for Media Layout](https://frontendcasebook.com/aspect-ratio-media/), [Lazy Loading the Wrong Image](https://frontendcasebook.com/image-lazy-above-fold/), [LCP Is Often Text, Not Your Hero Image](https://frontendcasebook.com/lcp-not-hero-image/).
<!-- casebook:end -->

## The problem

An unsized hero loads and shoves the page down, which counts as Cumulative Layout Shift. Reserving the **aspect box** (`width`/`height` or CSS aspect-ratio) at the image's real ratio means the load paints pixels without moving neighbors.

Late banners, ads and web fonts shift layout in the same way, so image dimensions are the first fix and not the only one.

## How it works

![Diagram: img, then reserve, then CLS=0](diagram.svg)

- `layoutShiftScore` ≈ impact × distance (simplified).
- `ImageSlot` with reserved size keeps the box stable on `load`.
- Unsized 0×0 → natural size produces CLS > 0.

The chapter's score multiplies the fraction of the viewport that moved by the distance it moved, as a share of the viewport's larger side. A slot with reserved width and height has its final box before the bytes arrive, so the load event moves nothing.

The third comparison scores a whole page the way CLS does. `pageView` generates 500 views of a feed page with a font swap, an unsized hero, a consent banner pushed in at the top, an ad that fills 70% of the time, 6 feed images that load as the reader scrolls, and a Load more button. `cls` groups shifts into bursts less than 1 s apart and at most 5 s long, takes the worst burst, and ignores shifts within 500 ms of a tap or key press, which is why Load more's 0.3 never counts. With nothing reserved, CLS at p75 was 0.376 and every view was over the 0.1 "good" threshold. Width and height on every image brought p75 to 0.15, a min-height on the ad slot to 0.114, and drawing the consent banner as an overlay instead of pushing content down to 0.033, with no view over 0.1. Summing every shift instead would have reported 1.136 at the start and 0.323 at the end, mostly the excluded Load more.

## The code

- [`layoutShiftScore`](images-and-cls.ts)
- [`createImageSlot`](images-and-cls.ts)

## Run it

```bash
npx tsx chapters/part-04/18-images-and-cls/demo.ts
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
[3/3] 500 views of a feed page: hero, consent banner, ad, 6 feed images, a font swap and Load more
fixes                                               CLS p75  sum of every shift p75  views over 0.1 %
--------------------------------------------------  -------  ----------------------  ----------------
nothing reserved                                    0.376    1.136                   100
width and height on every image                     0.15     0.569                   79
images sized, plus a min-height on the ad slot      0.114    0.423                   29
all of that, plus the consent banner as an overlay  0.033    0.323                   0

RESULT: unsized CLS 1.0000; reserved CLS 0.0000.
        Width/height reserved → CLS 0 on load; unsized heroes shift the page.
        500 views: CLS p75 0.376 with nothing reserved (100% over 0.1); sizing images 0.15; reserving the ad slot 0.114; an overlay banner 0.033 (0% over 0.1).
```
<!-- demo-output:end -->

## Trade-offs

| | Reserved box | Unsized |
|---|---|---|
| CLS | 0 on load | Often large |
| Markup | Need dims or aspect-ratio | "Simple" |
| LCP | Still optimize priority | Heroes hurt both CLS and UX |

Reserving space costs a little markup and a decision about aspect ratio, but it is often the cheapest CLS fix. LCP is a separate problem: the hero still needs high fetch priority, the right size and no lazy loading.

Every source of late content needs a reserved box, not only images: ads, embeds and banners shift the page just as hard. A reserved ad slot that stays empty keeps its space, and collapsing it later shifts the page again.

**Model limits:** the image slot scores one shift as impact times distance, using the image's own box in place of the content it pushes down. The page comparison uses the real session windows and input exclusion, but gives each source a fixed or random score instead of measuring geometry, and invents how often each source fires.

## How it's done in production

- web.dev [Cumulative Layout Shift](https://web.dev/articles/cls): definition, thresholds and the score formula
- web.dev [Optimize CLS](https://web.dev/articles/optimize-cls): images, ads, fonts and dynamic content fixes
- web.dev [Browser-level image lazy-loading](https://web.dev/articles/browser-level-image-lazy-loading): and why not to apply it to the LCP image
- MDN [Responsive images](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images): `srcset`, `sizes` and `picture`

## Interview angle

1. How do you stop images from shifting the layout? *Hint:* Reserve the box with width and height attributes or `aspect-ratio`, so the browser knows the intrinsic size before the bytes arrive: the hero's shift went from 1.0 to 0. *Follow-up:* What about ads and embeds whose size is unknown?
2. How is CLS actually computed? *Hint:* It is the largest burst of shifts less than 1 s apart within 5 s, ignoring shifts just after input; summing everything would have reported 1.136 instead of 0.376. *Follow-up:* Why does a long-lived page need windows instead of a total?
3. Which fixes matter most on a real page? *Hint:* Sizing images took p75 from 0.376 to 0.15, an ad min-height to 0.114 and an overlay banner to 0.033. *Follow-up:* How would you find the biggest sources in field data?
4. Why did the Load more shift not count? *Hint:* Shifts within 500 ms of a discrete input are excluded, so its 0.3 never entered CLS. *Follow-up:* What if the new content arrives 2 s after the click?
5. What loading strategy should the LCP image use? *Hint:* Never lazy-load it; give it `fetchpriority="high"`, size it with `srcset`, and preload it if it is discovered late. *Follow-up:* When is a preload hint harmful?
6. How do `srcset` and `sizes` work together? *Hint:* `srcset` lists candidate widths and `sizes` states the slot's layout width, so the browser picks the smallest adequate file (challenge 1). *Follow-up:* What happens if `sizes` is omitted?
7. How can a low-quality placeholder avoid layout shift? *Hint:* Render it inside the same reserved box and swap the source, so no dimension changes on load (challenge 2). *Follow-up:* How do you keep the placeholder from costing more than it saves?
8. How do you verify CLS in field data? *Hint:* Collect it with the web-vitals library, whose attribution build names the shifting element, and compare with CrUX's page and origin figures; lab runs miss late ads and images loaded while scrolling. *Follow-up:* Which element does the attribution point to?

## Red flags

- Heroes without dimensions
- Lazy-loading the LCP image
- Injecting banners above content late
- Celebrating lab scores only

## Challenges

1. **`pickSrcSet`**: choose the smallest candidate that satisfies the slot width at a given device pixel ratio.
2. **`createLqipSlot`**: a blur-up placeholder that swaps to the full image without shifting layout.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-04/18-images-and-cls).

## Go further

- [Chapter 20](../20-web-vitals/) web vitals
- CrUX field CLS
