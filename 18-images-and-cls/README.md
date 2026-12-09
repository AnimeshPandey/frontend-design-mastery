# 18 · Images & CLS

> Reserve width/height so image load contributes CLS 0.

## The problem

An unsized hero loads and shoves the page — Cumulative Layout Shift. Reserving the **aspect box** (`width`/`height` or CSS aspect-ratio) means the load paints pixels without moving neighbors.

## How it works

![Diagram](../assets/18-images-and-cls.svg)

- `layoutShiftScore` ≈ impact × distance (simplified).
- `ImageSlot` with reserved size keeps the box stable on `load`.
- Unsized 0×0 → natural size produces CLS > 0.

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
| Markup | Need dims or aspect-ratio | “Simple” |
| LCP | Still optimize priority | Heroes hurt both CLS and UX |

## How it's done in production

- web.dev CLS
- HTML width/height attributes history
- Don't `loading=lazy` your LCP image

## Interview angle

1. Stop CLS from images. *Follow-up:* Ads/embeds.
2. LCP image loading strategy.
3. srcset + sizes example.
4. AVIF/WebP negotiation.
5. LQIP without shift.
6. Background vs <img> for LCP.
7. `picture` art direction.
8. Verify CLS in field data.

## Red flags

- Heroes without dimensions
- Lazy-loading the LCP image
- Injecting banners above content late
- Celebrating lab scores only

## Challenges

1. **`pickSrcSet`** — density-aware candidate.
2. **`createLqipSlot`** — blur-up without shift.

## Go further

- Chapter 20 web vitals
- CrUX field CLS
