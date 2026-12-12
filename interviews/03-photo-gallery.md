# Interview 03 · Design a photo gallery with a lightbox

> 45-minute frontend system design mock. Chapters: 08, 11, 14, 17, 18, 19, 21.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Grid, lightbox, deep links, keyboard, touch |
| Estimate | 5 | Thumbnails, nodes, image bytes |
| API and client model | 5 | Album pages, photo detail, URLs |
| Component tree | 10 | Windowed grid, portal, focus handling |
| Deep dives | 15 | Windowing, LCP and CLS, focus, lazy lightbox, cancelled decodes |
| Wrap | 5 | Prefetch, orientation, memory |

## Clarifying questions

1. What is the main view? → A grid of thumbnails that opens a full-size lightbox.
2. Are photos deep-linkable? → Yes, `/albums/42/photos/9001` opens the lightbox directly.
3. Is keyboard navigation required? → Arrows move between photos, Escape closes, Tab stays inside the dialog.
4. Is touch swipe needed? → Nice to have, not for the first version.
5. How big is an album? → Up to 10,000 photos.
6. Where is it used? → Public pages and logged-in albums, mostly on mobile.
7. What is the image pipeline? → The server supplies several widths per photo and a dominant colour.
8. Is there video? → No, stills only.
9. What about slow networks? → A blur-up placeholder and a clear loading state in the lightbox.

## Client-cost estimate

- **Thumbnails:** about 10,000 photos, about 30 visible in a viewport, so mount roughly 30 to 50 cells and virtualize the rest.
- **Bytes:** a 200 px thumbnail is about 15 KB, so the first screen is about 450 KB, while a full image is 1 to 3 MB and loads only on open.
- **LCP:** the grid's largest thumbnail on the page, and the full image on the lightbox-open path.
- **Memory:** decoded bitmaps are large, so keep only the current photo and its neighbours decoded.

## API and client model

- `GET /albums/:id/photos?cursor=` returns `{ photos: [{ id, width, height, thumbUrl, color }], nextCursor }`.
- `GET /photos/:id` returns the full-size URLs, dimensions, caption and EXIF orientation.
- Client state: a list of photo ids per album page, an entity map by id, the open photo id mirrored in the URL, and a prefetch set for neighbours.

## Component tree

```text
AlbumRoute
  GridVirtualizer (rows of thumbs + spacer)
    Thumb (reserved aspect box, blur-up colour)
  LightboxPortal (lazy chunk, focus trap, aria-modal)
    FullImage (reserved box, priority load)
    PrevNext + counter (polite live region)
```

## Deep dives

- [11 virtualized list](../chapters/part-03/11-virtualized-list/): a naive list mounts 50,000 nodes while the window mounts 23, so a 10,000-photo grid mounts only the visible rows.
- [18 images and CLS](../chapters/part-04/18-images-and-cls/): an unsized image scores a CLS of 1.0000 and a reserved box scores 0.0000, so every thumbnail and the lightbox image declare their size from the API.
- [21 accessible patterns](../chapters/part-04/21-accessible-patterns/): closing the dialog restores focus to open-modal-btn and records 2 polite announcements, so closing a lightbox returns focus to the thumbnail that opened it.
- [14 selection and focus](../chapters/part-03/14-selection-and-focus/): one tabIndex of 0 makes the grid a single tab stop, with arrows moving between thumbnails.
- [17 code splitting](../chapters/part-04/17-code-splitting/): the initial download is 60 B because lazy routes stay out, a cold navigation waits 8 ms and a preloaded one waits 0 ms, so the lightbox is a lazy chunk preloaded on thumbnail hover.
- [08 abort, races and stale results](../chapters/part-02/08-abort-races-and-stale/): 1 request is aborted and 0 remain in flight, so rapid arrow presses cancel image loads for photos the user has already passed.

## Accessibility and security

The lightbox is a modal dialog: trap Tab, set `aria-modal`, make the background inert and restore focus on close. Give each thumbnail an accessible name from the caption, announce the position ("photo 4 of 10,000") politely, and respect `prefers-reduced-motion` for transitions. Captions are user-generated, so render them as text. Signed image URLs should expire, and deep links must not leak private photos to logged-out users.

## Wrap

Prefetch the next and previous photo, apply EXIF orientation on the server or with `image-orientation`, and watch memory during rapid swiping: [19 memory leaks](../chapters/part-04/19-memory-leaks/) shows 100 retained listeners without cleanup against 2 with it, which is the check for the lightbox's key handlers. Track LCP on album pages, CLS on open, and INP for arrow navigation.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Serves responsive images with srcset and reserved boxes, lazy-loads below the fold and never lazy-loads the first image.
- **Senior:** Builds the lightbox as a modal dialog with a focus trap, Escape to close and focus returned to the thumbnail.
- **Senior:** Virtualizes a grid of thousands of thumbnails and preloads the next and previous full-size images.
- **Staff:** Puts image transforms behind a CDN contract (sizes, formats, quality) that every team uses instead of ad hoc URLs.
- **Staff:** Tracks LCP and bytes per view by device, and budgets image weight per page template.
- **Staff:** Ships the lightbox as a shared accessible component with tests other teams can rely on.
- **Principal:** Weighs an image CDN service against in-house resizing by cost per million views and engineering time.
- **Principal:** Decides on formats such as AVIF by browser support, encode cost and storage, with a date to revisit.
- **Principal:** Sets policy for user uploads: moderation, metadata stripping and retention, owned by one team.

## Red flags

- Mounting 10,000 img elements
- No focus trap, or focus lost when the lightbox closes
- Lazy-loading the full-size image the lightbox is waiting for
- Thumbnails without reserved dimensions
- Leaving key and resize listeners attached after the lightbox closes

## Follow-ups

1. How do you make the URL, browser Back and the open photo agree?
2. What would you change for a masonry layout with variable heights?
3. How do you avoid downloading full-size images the user never opens?
4. How would you support pinch zoom without breaking page scroll?
5. What happens to focus if the open photo is deleted by another tab?
6. How would you measure whether blur-up improved perceived speed?
