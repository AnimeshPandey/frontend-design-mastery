# Interview 03 · Design photo gallery/lightbox

> 45-minute frontend system design mock. Chapters: 11, 14, 17, 18.


## Time box

| Step | Minutes |
|------|---------|
| Clarify | 5 |
| Estimate (client cost) | 5 |
| API & client model | 5 |
| Component tree | 10 |
| Deep dives | 15 |
| Wrap | 5 |

## Clarifying questions

1. Grid + lightbox?
2. Deep-link photo?
3. Mobile swipe?
4. EXIF orientation?
5. Albums size?
6. Download allowed?
7. SEO?
8. Watermark?

### Sample assumptions

- Grid + lightbox? → assume a concrete answer before estimating
- Deep-link photo? → assume a concrete answer before estimating
- Mobile swipe? → assume a concrete answer before estimating
- EXIF orientation? → assume a concrete answer before estimating

## Client-cost estimate (example)

Say assumptions out loud: DOM budget for visible rows, requests/min after debounce, main-thread >50ms is a long task, memory for unbounded caches.

Work a sketch: viewport rows × nodes/row; keystroke rate × debounce; media weight.

## API & client model

Sketch endpoints + normalized entities + cache keys. Prefer ids in lists, entities in a store ([09-normalized-cache](../09-normalized-cache/)).

## Component tree

```
Route
  Shell
    PrimarySurface
      VirtualWindow / Form / Stream
    LiveRegion / FocusTrap as needed
```

Wire data flow arrows verbally: user event → optimistic state → network → confirm/rollback.

## Deep dives

- [11-virtualized-list](../11-virtualized-list/) — run the demo and cite the RESULT number
- [18-images-and-cls](../18-images-and-cls/) — run the demo and cite the RESULT number
- [14-selection-and-focus](../14-selection-and-focus/) — run the demo and cite the RESULT number
- [17-code-splitting](../17-code-splitting/) — run the demo and cite the RESULT number

## Strong answer outline

Virtualize thumbs; focus trap lightbox; lazy chunk; LCP image sized.

Practice aloud in 2 minutes before the deep dives.

## Wrap

Bottlenecks, a11y (focus, announcements), security (XSS, tokens), metrics (LCP/INP/CLS). Name what you would measure first in production.

## Red flags

- Skipping AbortController / latest-wins
- Mounting huge lists without virtualization
- Debouncing irreversible actions
- Tokens in localStorage
- Ignoring CLS from unsized media
- await-in-loop waterfalls without justification

## Follow-ups

1. What breaks on a low-end Android phone?
2. How do you test races with a fake clock?
3. Where does SSR change the design?
4. What is the losing alternative you rejected?
5. Which demo number would you cite under pressure?
