# 60 · Adaptive Bitrate and Media Pipeline

> Level: L5 · Part 15 · Builds on: 17, 28

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/60-adaptive-bitrate-and-media-pipeline/).
<!-- casebook:end -->

## The problem

A video player streams a video as short segments, each encoded at several bitrates, and picks a bitrate for every segment while the network changes underneath it. Pick too high and the buffer runs dry and the video stalls; pick too low and people watch a blurry picture on a fast link; switch too often and the picture visibly jumps. A fixed top bitrate is unwatchable on a varying link: across the demo's 100 seeded traces it stalls 7304 times. A rule that trusts the last segment's measured throughput looks reasonable and still stalls 18 times on a 60 s buffer, because a throughput measurement describes the past, and a large segment started just before the link drops takes longer to arrive than the buffer lasts.

## How it works

![Diagram](diagram.svg)

`makeTrace(rng, seconds)` produces per-second throughput that switches between regimes of about 5, 2 and 0.6 Mbps with ±40% noise. `simulate(trace, rule, segments, maxBufferS)` plays a 5-minute video in 4 s segments on a 400 to 6000 kbps ladder, in 0.1 s ticks. It downloads one segment at a time while the buffer is below its maximum, asks the `rule` for a ladder rung before each download, measures the segment's throughput when it lands, and plays from the buffer once it holds a segment. When the buffer empties before the end, that is a stall, and playback resumes once a segment is buffered again. Each session reports bitrates, stalls, stalled seconds, startup time, switches and `qoe`, the linear quality-of-experience score from the MPC paper: mean bitrate in Mbps minus switch magnitude, minus stall and startup seconds weighted by the top bitrate.

`throughputRule` picks the highest rung under 90% of the last measured throughput. `bufferRule(reservoir, cushion)` is a simplified form of the buffer-based approach from the BBA paper: it ignores throughput, picks the lowest rung while the buffer is below the reservoir, the top rung above the cushion (a buffer level here, the paper's reservoir plus cushion), and scales linearly between. The paper's BBA-0 also holds the current rung until its rate map crosses the next rung up or down; this rule does not. With a 60 s buffer the buffer-based rule never stalls (0 against 18) and averages 2452 kbps against 1991, because the buffer itself absorbs the drops. With a live-like 12 s buffer it stalls 188 times against 93: there is no buffer to reason with. In both cases it switches far more, 28.8 times per video even with 60 s, which is what the first challenge fixes.

## The code

- [`LADDER`, `Rule`, `throughputRule`, `bufferRule`, `fixedRule`](adaptive-bitrate-and-media-pipeline.ts)
- [`makeTrace`](adaptive-bitrate-and-media-pipeline.ts)
- [`simulate`, `qoe`](adaptive-bitrate-and-media-pipeline.ts)

## Run it

```bash
npx tsx chapters/part-15/60-adaptive-bitrate-and-media-pipeline/demo.ts
npx vitest run 60-adaptive-bitrate-and-media-pipeline
```

<!-- demo-output:start -->
```text
MODEL: a 5-minute video in 4 s segments (400–6000 kbps ladder) over 100 seeded 10-minute traces that switch between ~5, ~2 and ~0.6 Mbps
[1/2] On-demand player, buffer up to 60 s
rule                                        stalls  stalled s  mean kbps  startup s  switches/video  QoE/segment
------------------------------------------  ------  ---------  ---------  ---------  --------------  -----------
fixed 400 kbps                              0       0          400        0.4        0.0             0.37
fixed 6000 kbps                             7304    38385      6000       6.2        0.0             -25.21
throughput rule (last segment × 0.9)        18      82         1991       0.4        10.4            1.70
buffer-based (reservoir 8 s, cushion 54 s)  0       0          2452       0.4        28.8            1.67
[2/2] Live-like player, buffer up to 12 s
rule                                        stalls  stalled s  mean kbps  startup s  switches/video  QoE/segment
------------------------------------------  ------  ---------  ---------  ---------  --------------  -----------
throughput rule (last segment × 0.9)        93      417        1888       0.4        11.4            1.31
buffer-based (reservoir 4 s, cushion 11 s)  188     941        2810       0.4        57.9            0.45

RESULT: 60 s buffer: the throughput rule stalls 18 times across 100 videos, buffer-based 0, at 1991 versus 2452 kbps.
        12 s buffer: throughput 93 stalls, buffer-based 188; buffer-based switches 28.8 times per video even with 60 s.
```
<!-- demo-output:end -->

## Trade-offs

Throughput rules react to the network quickly and start well, but measurements are noisy and backward-looking, so they overshoot when the link drops and need a safety margin that costs quality the rest of the time. Buffer-based rules stall less on long on-demand buffers and get as much quality or more out of the same link, but they need room: with a short live buffer there is nothing to steer by, and they switch often unless smoothed. Most production players combine both (dash.js, hls.js and ExoPlayer do; Shaka's default rule uses bandwidth alone), add hysteresis so quality does not flip back and forth, and tune for startup: starting low and climbing gives a fast first frame; starting high gives a sharp first frame after a longer wait. A bigger buffer protects against stalls but costs memory, wasted bytes when people stop watching, and latency for live streams. The QoE weights encode a product decision, how many seconds of stall a sharper picture is worth, and should be chosen deliberately, not inherited.

**Model limits:** one download at a time with no request latency, a constant segment size per bitrate (real encodes vary by scene), a synthetic regime-switching trace rather than measured network traces, and playback resuming after one buffered segment. There is no media decoding, Media Source Extensions buffer management or codec choice, and no CDN; the relative behaviour of the rules, not the exact stall counts, is the point.

## How it's done in production

- [MDN: Media Source Extensions API](https://developer.mozilla.org/en-US/docs/Web/API/Media_Source_Extensions_API) and [W3C Media Source Extensions](https://www.w3.org/TR/media-source-2/): how a web player appends segments to a media element
- [web.dev: Media Source Extensions basics](https://web.dev/articles/media-mse-basics): a walkthrough of appending and managing buffers
- [RFC 8216: HTTP Live Streaming](https://www.rfc-editor.org/rfc/rfc8216) and [Apple's HLS authoring specification](https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices): playlists, segments and bitrate ladders
- Huang et al., [A buffer-based approach to rate adaptation](https://yuba.stanford.edu/~nickm/papers/sigcomm2014-video.pdf): the BBA paper, measured on Netflix traffic
- Yin et al., [A control-theoretic approach for dynamic adaptive video streaming over HTTP](https://www.cs.cmu.edu/~xia/resources/Documents/Yin_sigcomm15.pdf): the MPC paper and its linear QoE metric
- [dash.js: ABR settings](https://dashif.org/dash.js/pages/usage/abr/settings.html) and [Shaka Player: network and buffering configuration](https://shaka-player-demo.appspot.com/docs/api/tutorial-network-and-buffering-config.html): production ABR rules and buffer settings

## Interview angle

1. Why does a throughput-based ABR rule still stall? *Hint:* The measurement describes the last segment, and a large segment started just before the link drops outlasts the buffer; it stalled 18 times across the demo's 100 videos on a 60 s buffer. *Follow-up:* What does a safety margin cost?
2. How does a buffer-based rule choose a bitrate? *Hint:* From buffer occupancy alone: lowest rung under a reservoir, top rung over a cushion, linear between; with a 60 s buffer it had 0 stalls at 2452 kbps. *Follow-up:* What happens at startup, when the buffer is empty?
3. Why is a buffer-based rule a poor fit for low-latency live streams? *Hint:* A live buffer of a few seconds leaves nothing to steer by; with 12 s the demo's buffer-based rule stalled 188 times against 93. *Follow-up:* What would you use instead?
4. How do you measure video quality of experience? *Hint:* Combine bitrate, stalls, startup time and switches, for example the MPC paper's linear score, and choose the weights as a product decision. *Follow-up:* How would you collect these from real users (chapter 52)?
5. Why add hysteresis to bitrate switching? *Hint:* Frequent visible quality jumps are annoying; climb one rung at a time with headroom and drop quickly when the buffer is in danger (the first challenge). *Follow-up:* Why drop faster than you climb?
6. How large should the player buffer be? *Hint:* Larger absorbs drops but wastes bytes when people leave early and adds latency to live streams. *Follow-up:* How does the answer differ for short clips and feature films?
7. What would you prefetch, and how much? *Hint:* The next segments at the current rung, plus segments around likely seek points, bounded by bytes with least-recently-used eviction (the second challenge). *Follow-up:* How do you avoid prefetching at a bitrate you will not use?
8. What is the browser's role in a streaming player? *Hint:* Media Source Extensions let the page fetch segments itself and append them to a media element's buffer; the page owns ABR, retries and buffer limits. *Follow-up:* What happens when the source buffer exceeds its quota?

## Red flags

- A single fixed bitrate for every network
- Trusting the last throughput sample with no margin or smoothing
- Buffer-based rules on a short live buffer
- Switching quality on every segment with no hysteresis
- Measuring only average bitrate and ignoring stalls and startup time
- Unbounded prefetch that wastes data for people who leave early

## Challenges

1. **`hybridRule`**: combine the throughput estimate (harmonic mean of recent segments) with the buffer-based rule and add hysteresis: climb at most one rung at a time and only with headroom, hold the current rung while the buffer is healthy. The test requires 0 stalls on a 60 s buffer across 100 traces, fewer switches than the buffer-based rule, and a better total QoE than both rules in this chapter.
2. **`createSegmentCache`**: a prefetch cache keyed by segment index and bitrate, bounded by total size in kbits with least-recently-used eviction; `has` counts as a use, and a segment larger than the whole cache is not stored.

```bash
npx vitest run --config vitest.challenges.config.ts 60-adaptive-bitrate-and-media-pipeline
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-15/60-adaptive-bitrate-and-media-pipeline).

## Go further

- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): fetching only what is needed next, applied to code instead of media
- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): pushing live updates over SSE and WebSockets
- [Chapter 52](../../part-14/52-frontend-observability/) (frontend observability): collecting stall and startup metrics from real sessions
- [Chapter 61](../61-timeseries-downsampling-and-charts/) (time-series downsampling and charts): another pipeline that trades fidelity for throughput
- Huang et al., [A buffer-based approach to rate adaptation](https://yuba.stanford.edu/~nickm/papers/sigcomm2014-video.pdf): the full argument and Netflix measurements
