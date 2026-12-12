# Interview 17 · Design a video streaming UI

> 45-minute frontend system design mock. Level: L5. Chapters: 17, 18, 21, 60.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | On demand or live, devices, DRM, captions, ads, offline |
| Estimate | 5 | Bitrate ladder, buffer size, startup budget, player bundle size |
| API and client model | 5 | Manifest, segments, playback events, player state machine |
| Component tree | 10 | Page shell, player core, ABR, buffer manager, controls, telemetry |
| Deep dives | 15 | Bitrate selection, startup, layout stability, accessible controls, QoE metrics |
| Wrap | 5 | Failure modes, metrics, rollout |

## Clarifying questions

1. On demand, live or both? → On demand first; live sports later with a target delay under 10 seconds.
2. Which devices? → Desktop and mobile browsers; TVs use a separate app.
3. How long are videos? → Clips of 1 to 10 minutes and films up to 3 hours.
4. Is content protected? → Films need DRM through Encrypted Media Extensions; clips do not.
5. Captions and audio tracks? → Captions in several languages are required; audio description on films.
6. Are there ads? → Pre-roll on clips only, served by a third party.
7. What matters most to the business? → Time to first frame and stall rate, then picture quality.
8. Is there autoplay? → Muted autoplay of clip previews in the feed, never with sound.
9. How do people navigate? → From a catalogue page to a watch page; the watch page is often shared as a link.

## Client-cost estimate

- **Ladder:** 400, 800, 1,500, 3,000 and 6,000 kbps in 4-second segments; a 6,000 kbps segment is 3 MB.
- **Buffer:** 60 seconds for on-demand (up to 45 MB at the top rung), a few seconds for low-latency live.
- **Startup:** first frame under 2 seconds on a 5 Mbps link means starting at a low rung and climbing.
- **Bundle:** the player core with ABR, MSE and DRM logic is 150 to 300 KB; the catalogue page must not pay for it.
- **Telemetry:** one event per state change plus a heartbeat every 30 seconds per session, batched.

## API and client model

- `GET /v1/videos/:id` returns title, poster with dimensions, duration, caption tracks and the manifest URL.
- `GET /v1/videos/:id/manifest.m3u8` (or a DASH MPD) lists renditions and segments; segments are immutable CDN URLs.
- `POST /v1/playback/events` takes batched events: start, first frame, stall start and end, bitrate switch, error, end, with session id.
- `POST /v1/licenses` exchanges a DRM license request for protected titles.
- Player state machine: idle, loading, playing, stalled, paused, seeking, ended, error; one source of truth that controls, telemetry and ABR read.

## Component tree

```text
WatchPage (server-rendered shell, poster with reserved size)
  PlayerLoader (dynamic import on intent: hover, viewport or click)
    PlayerCore (state machine, MediaSource, SourceBuffer management)
      AbrController (throughput estimate, buffer level, hysteresis)
      SegmentFetcher (retries, prefetch cache, CDN failover)
      DrmSession (EME, license requests)
    Controls (native-like buttons, keyboard, captions menu)
    CaptionRenderer (WebVTT, user styling)
    Telemetry (QoE events, batched)
```

## Deep dives

- [60 adaptive bitrate and media pipeline](../chapters/part-15/60-adaptive-bitrate-and-media-pipeline/): on a 60 s buffer the throughput rule stalls 18 times across 100 videos and buffer-based selection 0, at 1991 versus 2452 kbps, but with a 12 s buffer buffer-based stalls 188 times against 93, so on-demand playback leans on buffer level, live leans on throughput, and both add hysteresis because buffer-based switches 28.8 times per video.
- [17 code splitting](../chapters/part-04/17-code-splitting/): a cold lazy route waits 8 ms in the model and a preloaded one 0 ms, so the player core is a separate chunk that loads on intent (hover or the poster entering the viewport) and the catalogue never downloads it.
- [18 images and CLS](../chapters/part-04/18-images-and-cls/): an unsized hero gives a layout shift of 1.0000 and a reserved one 0.0000, so the poster and player box reserve the video's aspect ratio before anything loads, and late controls or ad slots never push the page.
- [21 accessible patterns](../chapters/part-04/21-accessible-patterns/): the dialog demo restores focus to its opener and records 2 live-region announcements, so the settings and captions menus trap and restore focus, and state changes such as "captions on" are announced politely without interrupting playback.

## Accessibility and security

Controls are real buttons with labels and keyboard shortcuts that do not clash with screen-reader keys; captions are on by user choice and styleable; autoplay is muted and respects reduced-motion settings. Third-party ad code runs in a sandboxed frame with a strict content security policy, never in the player's own context, and DRM license requests are tied to the signed-in session.

## Wrap

Load the player on intent, reserve its box, start low and let buffer level and measured throughput drive bitrate with hysteresis, keep one state machine as the source of truth, and measure what viewers feel: time to first frame, stall ratio, bitrate and switches. Watch these per device and CDN, and roll out ABR changes behind a flag with QoE guardrails.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Explains segments, a bitrate ladder and how throughput-based and buffer-based selection fail differently.
- **Senior:** Reserves the player's layout box and loads the player core only on intent.
- **Senior:** Models playback as one state machine that controls, telemetry and ABR all read.
- **Staff:** Defines the QoE metrics and their weights with product, and rolls out ABR changes as experiments with stall guardrails.
- **Staff:** Plans buffer sizes separately for on-demand and live, including memory limits on low-end phones.
- **Staff:** Isolates third-party ad code and handles ad failures without blocking content.
- **Principal:** Decides between an open-source player, a vendor player and an in-house core, by DRM needs, device reach and the cost of owning streaming expertise.
- **Principal:** Negotiates the encoding ladder and CDN strategy with the video platform team as a cost and quality trade-off.
- **Principal:** Sets the path to low-latency live without forking the on-demand player.

## Red flags

- A single fixed bitrate or a top-quality start that stalls
- Switching quality on every segment with no hysteresis
- Shipping the player to every catalogue page
- A player box with no reserved size
- Measuring average bitrate and ignoring stalls and startup time
- Ad code running in the player's own context

## Follow-ups

1. How would you cut time to first frame for videos people are likely to open next?
2. What changes for live sports with a 10-second delay target?
3. How do you handle a seek into a part of the video that is not buffered?
4. A CDN region starts returning slow segments. What does the player do?
5. How do you test ABR changes before shipping them to everyone?
6. How do you keep memory under control on a 3-hour film on a phone?
