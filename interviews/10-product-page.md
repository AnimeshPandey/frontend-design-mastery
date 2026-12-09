# Interview 10 · Design e-commerce product page

> 45-minute frontend system design mock. Chapters: 06, 07, 17, 18, 20, 26.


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

1. SEO critical?
2. Variants?
3. Reviews?
4. Mid-tier mobile?
5. SSR?
6. Personalization?
7. Inventory realtime?
8. A/B?

### Sample assumptions

- SEO critical? → assume a concrete answer before estimating
- Variants? → assume a concrete answer before estimating
- Reviews? → assume a concrete answer before estimating
- Mid-tier mobile? → assume a concrete answer before estimating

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

- [26-ssr-hydration](../26-ssr-hydration/) — run the demo and cite the RESULT number
- [18-images-and-cls](../18-images-and-cls/) — run the demo and cite the RESULT number
- [07-request-waterfalls](../07-request-waterfalls/) — run the demo and cite the RESULT number
- [17-code-splitting](../17-code-splitting/) — run the demo and cite the RESULT number

## Strong answer outline

SSR + hydration; LCP image reserved; defer reviews chunk; avoid hydration mismatch.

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
