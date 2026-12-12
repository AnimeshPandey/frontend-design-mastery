# Interview 10 · Design an e-commerce product page

> 45-minute frontend system design mock. Chapters: 06, 07, 17, 18, 20, 26.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | SEO, variants, reviews, device class, personalization |
| Estimate | 5 | TTFB, LCP image, request waterfall, cache strategy |
| API and client model | 5 | Product JSON, reviews cursor, inventory |
| Component tree | 10 | Server page, gallery, variant form, hydrated islands |
| Deep dives | 15 | Rendering, LCP, deferral, caching, field metrics |
| Wrap | 5 | Hydration risks, layout stability, metrics |

## Clarifying questions

1. How important is SEO? → Critical: product pages are the landing pages from search.
2. What varies per user? → Price and stock by region and a signed-in discount; everything else is shared.
3. What are variants? → Size and colour pickers that change the image, price and availability.
4. How are reviews shown? → A summary at the top and a paginated list below the fold.
5. Which devices? → Mid-tier mobile on 4G is the budget device.
6. How fresh is stock? → Within a minute, but the page need not be rebuilt for it.
7. Is the gallery interactive? → Swipe and zoom on the main image.
8. What about third-party scripts? → Analytics and a reviews widget, both non-critical.
9. Is the cart on the page? → An add-to-cart island that must work as early as possible.

## Client-cost estimate

- **Rendering:** a server-rendered page puts the title, price and hero image in the first HTML, so LCP does not wait for client JavaScript.
- **LCP:** the hero image is the LCP element, so it must not be lazy-loaded and needs high fetch priority and reserved dimensions.
- **Requests:** the critical JSON should be one request, because three sequential 200 ms calls would add 600 ms before anything renders.
- **JavaScript:** the first load carries only the gallery and add-to-cart code, with reviews and recommendations deferred.

## API and client model

- `GET /products/:id` returns title, variants, media and price for the default region, cacheable at the edge.
- `GET /products/:id/reviews?cursor=` returns a page of reviews and the rating summary.
- `GET /products/:id/inventory?variant=` returns stock and personalised price, fetched on the client after hydration.
- Client state: the selected variant in the URL, an entity store for variants, a reviews list by cursor and an optimistic cart.

## Component tree

```text
ProductPage (server-rendered, streamed)
  Gallery (hero image first, reserved box)
  VariantForm (island: hydrates early)
  AddToCart (island)
  ReviewsSection (lazy chunk, loads when near the viewport)
  Recommendations (deferred, no layout shift)
```

## Deep dives

- [26 SSR and hydration](../chapters/part-06/26-ssr-hydration/): a drifting clock gives 1 mismatch, stable inputs give 0 and ten random renders give 10, so randomised recommendations must not be rendered into server HTML.
- [18 images and CLS](../chapters/part-04/18-images-and-cls/): an unsized image scores a CLS of 1.0000 and a reserved box scores 0.0000, so the gallery and the reviews insertion reserve their space.
- [17 code splitting](../chapters/part-04/17-code-splitting/): the initial download is 60 B with lazy routes excluded, a cold load waits 8 ms and a preloaded one waits 0 ms, so reviews are a lazy chunk preloaded when the section nears the viewport.
- [06 HTTP cache headers](../chapters/part-02/06-http-cache-headers/): at t=30 s a max-age=60 response is a HIT with no network and at t=90 s it revalidates, so the HTML gets a short shared cache while personalised data is fetched separately.
- [07 request waterfalls](../chapters/part-02/07-request-waterfalls/): sequential steps cost 600 ms against 200 ms in parallel, so product, reviews summary and inventory are requested together, not one after another.
- [20 web vitals](../chapters/part-04/20-web-vitals/): the demo's LCP is hero-img at 900 ms and a long task lifts INP from 40 ms to 260 ms, so field data per template decides whether the page is healthy.

## Accessibility and security

Give every image meaningful alt text, make the variant pickers a labelled radio group, keep the gallery operable by keyboard, and announce price and stock changes politely. Reviews are user-generated, so render them as text and sanitise any rich content. Do not put personalised data in shared HTML, and send a CSP that restricts third-party scripts.

## Wrap

Watch hydration cost on mid-tier phones, because SSR trades TTFB and CPU for faster first paint. Reserve space for late content such as reviews and recommendations to keep CLS at 0, and defer third-party scripts. Track LCP, CLS, INP and TTFB per template, plus conversion by device.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Server-renders the critical content, gives the hero image high priority and reserves space for late content.
- **Senior:** Keeps randomness and time out of server HTML to avoid hydration mismatches.
- **Senior:** Fetches personalised price and stock after hydration and in parallel, not in a waterfall.
- **Staff:** Splits the page into islands owned by different teams, each with a JavaScript budget.
- **Staff:** Designs caching layers (CDN HTML, edge data, client cache) with clear invalidation owners.
- **Staff:** Tracks Core Web Vitals per template and blocks releases that regress them.
- **Principal:** Weighs SSR, static generation and edge rendering by cost per million views and freshness.
- **Principal:** Decides who owns third-party scripts on the page and the budget each may use.
- **Principal:** Connects page speed to conversion with data, so performance work is funded on evidence.

## Red flags

- A client-only product page for a page that must rank
- Hydration mismatches from random or time-based recommendations
- Layout shift when reviews or ads insert above content
- Lazy-loading the LCP image
- Caching personalised HTML under a shared key

## Follow-ups

1. How do you keep price correct when the cached HTML is minutes old?
2. When would static generation with revalidation beat per-request SSR?
3. How do you make the variant picker work before hydration finishes?
4. What do you do about a third-party reviews widget that blocks the main thread?
5. How would you roll out a new template safely?
6. What would you measure to prove the page is fast for real users?
