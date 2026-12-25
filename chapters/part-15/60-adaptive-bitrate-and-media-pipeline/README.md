# 60 · Adaptive Bitrate and Media Pipeline

> Level: L5 · Part 15 · Builds on: 17, 28

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/60-adaptive-bitrate-and-media-pipeline/).
<!-- casebook:end -->

## The problem

A video player streams a video as short segments, each encoded at several bitrates, and picks a bitrate for every segment while the network changes underneath it. Pick too high and the buffer runs dry and the video stalls; pick too low and people watch a blurry picture on a fast link; switch too often and the picture visibly jumps. A fixed top bitrate is unwatchable on a varying link: across the demo's 100 seeded traces it stalls 7304 times. A rule that trusts the last segment's measured throughput looks reasonable and still stalls 18 times on a 60 s buffer, because a throughput measurement describes the past, and a large segment started just before the link drops takes longer to arrive than the buffer lasts.

## How it works

![Diagram: throughput trace, then ABR rule, then buffer + QoE](diagram.svg)

`makeTrace(rng, seconds)` produces per-second throughput that switches between regimes of about 5, 2 and 0.6 Mbps with ±40% noise. `simulate(trace, rule, segments, maxBufferS)` plays a 5-minute video in 4 s segments on a 400 to 6000 kbps ladder, in 0.1 s ticks. It downloads one segment at a time while the buffer is below its maximum, asks the `rule` for a ladder rung before each download, measures the segment's throughput when it lands, and plays from the buffer once it holds a segment. When the buffer empties before the end, that is a stall, and playback resumes once a segment is buffered again. Each session reports bitrates, stalls, stalled seconds, startup time, switches and `qoe`, the linear quality-of-experience score from the MPC paper: mean bitrate in Mbps minus switch magnitude, minus stall and startup seconds weighted by the top bitrate.

`throughputRule` picks the highest rung under 90% of the last measured throughput. `bufferRule(reservoir, cushion)` is a simplified form of the buffer-based approach from the BBA paper: it ignores throughput, picks the lowest rung while the buffer is below the reservoir, the top rung above the cushion (a buffer level here, the paper's reservoir plus cushion), and scales linearly between. The paper's BBA-0 also holds the current rung until its rate map crosses the next rung up or down; this rule does not. With a 60 s buffer the buffer-based rule never stalls (0 against 18) and averages 2452 kbps against 1991, because the buffer itself absorbs the drops. With a live-like 12 s buffer it stalls 188 times against 93: there is no buffer to reason with. In both cases it switches far more, 28.8 times per video even with 60 s, which is what the first challenge fixes.

**Buffer size.** The third comparison asks how far ahead an on-demand player should fetch when people stop watching early. `bufferCost` plays the same 100 traces with the throughput rule under five buffer caps, assumes each viewer stops at a random whole second of the video (a model assumption, not measured viewing data), and counts what they had fetched past that point. Buffering up to 10 s stalled 110 times and 20 s 27 times. From 30 s on the count stays at 18: every one of those stalls comes in the first 48 s of a video, at the same moment whatever the cap, so a bigger cap never comes into play. The data cost keeps growing. A viewer who stops early had fetched 6.24 MB they never watched with a 30 s cap, 10.24 MB with 60 s and 12.07 MB with 120 s, 23% of everything they downloaded, while the mean bitrate rose only from 1941 to 2006 kbps and the worst session held 45.7 MB ahead of the playhead, against 13.5 MB with 30 s. For scale, Shaka Player's default [`bufferingGoal`](https://shaka-project.github.io/shaka-player/docs/api/shaka.extern.html#.StreamingConfiguration) is 10 s and hls.js's default [`maxBufferLength`](https://github.com/video-dev/hls.js/blob/master/docs/API.md#maxbufferlength) is 30 s.

## The code

- [`LADDER`, `Rule`, `throughputRule`, `bufferRule`, `fixedRule`](adaptive-bitrate-and-media-pipeline.ts)
- [`makeTrace`](adaptive-bitrate-and-media-pipeline.ts)
- [`simulate`, `qoe`](adaptive-bitrate-and-media-pipeline.ts)
- [`BUFFER_CAPS`, `bufferCost`](adaptive-bitrate-and-media-pipeline.ts)

## Run it

```bash
npx tsx chapters/part-15/60-adaptive-bitrate-and-media-pipeline/demo.ts
npx vitest run 60-adaptive-bitrate-and-media-pipeline
```

<!-- demo-output:start -->
```text
MODEL: a 5-minute video in 4 s segments (400–6000 kbps ladder) over 100 seeded 10-minute traces that switch between ~5, ~2 and ~0.6 Mbps
[1/3] On-demand player, buffer up to 60 s
rule                                        stalls  stalled s  mean kbps  startup s  switches/video  QoE/segment
------------------------------------------  ------  ---------  ---------  ---------  --------------  -----------
fixed 400 kbps                              0       0          400        0.4        0.0             0.37
fixed 6000 kbps                             7304    38385      6000       6.2        0.0             -25.21
throughput rule (last segment × 0.9)        18      82         1991       0.4        10.4            1.70
buffer-based (reservoir 8 s, cushion 54 s)  0       0          2452       0.4        28.8            1.67
[2/3] Live-like player, buffer up to 12 s
rule                                        stalls  stalled s  mean kbps  startup s  switches/video  QoE/segment
------------------------------------------  ------  ---------  ---------  ---------  --------------  -----------
throughput rule (last segment × 0.9)        93      417        1888       0.4        11.4            1.31
buffer-based (reservoir 4 s, cushion 11 s)  188     941        2810       0.4        57.9            0.45
[3/3] Each viewer stops at a random second: how far ahead should the throughput rule buffer?
on-demand player    stalls  mean kbps  QoE/segment  MB fetched, never watched  share never watched  most MB held ahead
------------------  ------  ---------  -----------  -------------------------  -------------------  ------------------
buffer up to 10 s   110     1880       1.21         2.36                       6%                   6.0
buffer up to 20 s   27      1908       1.60         4.39                       10%                  9.8
buffer up to 30 s   18      1941       1.65         6.24                       14%                  13.5
buffer up to 60 s   18      1991       1.70         10.24                      20%                  24.8
buffer up to 120 s  18      2006       1.73         12.07                      23%                  45.7

RESULT: 60 s buffer: the throughput rule stalls 18 times across 100 videos, buffer-based 0, at 1991 versus 2452 kbps.
        12 s buffer: throughput 93 stalls, buffer-based 188; buffer-based switches 28.8 times per video even with 60 s.
        viewers who stop early: buffer up to 10 s 110 stalls and 2.36 MB never watched per viewer; 30 s 18 and 6.24 MB; 120 s still 18 stalls but 12.07 MB, 23% of what they fetched.
```
<!-- demo-output:end -->

## Trade-offs

Throughput rules react to the network quickly and start well, but measurements are noisy and backward-looking, so they overshoot when the link drops and need a safety margin that costs quality the rest of the time. Buffer-based rules stall less on long on-demand buffers and get as much quality or more out of the same link, but they need room: with a short live buffer there is nothing to steer by, and they switch often unless smoothed. Most production players combine both (dash.js, hls.js and ExoPlayer do; Shaka's default rule uses bandwidth alone), add hysteresis so quality does not flip back and forth, and tune for startup: starting low and climbing gives a fast first frame; starting high gives a sharp first frame after a longer wait. A bigger buffer protects against stalls but costs memory, wasted bytes when people stop watching, and latency for live streams. The QoE weights encode a product decision, how many seconds of stall a sharper picture is worth, and should be chosen deliberately, not inherited.

Size an on-demand buffer from where the stalls happen, not from the most memory the device allows. Once the stalls that remain happen at the same moments whatever the cap, extra seconds ahead buy no fewer stalls and a little bitrate, and every viewer who leaves early pays for them in data: 6.24 MB at 30 s against 12.07 MB at 120 s here. The early stalls need a more careful rule while the buffer is still small, and the buffer needs a cap in bytes as well as seconds, because 120 s at the 6000 kbps rung is 90 MB. The linear QoE score does not count data at all: it rose from 1.65 to 1.73 between 30 s and 120 s, so a buffer chosen by QoE alone comes out at the largest cap.

**Model limits:** one download at a time with no request latency, a constant segment size per bitrate (real encodes vary by scene), a synthetic regime-switching trace rather than measured network traces, and playback resuming after one buffered segment. There is no media decoding, Media Source Extensions buffer management or codec choice, and no CDN; the relative behaviour of the rules, not the exact stall counts, is the point. The buffer-size comparison assumes each viewer stops at a uniformly random second, counts a segment still downloading as wasted, ignores the back buffer kept behind the playhead, and tests only the throughput rule.

## How it's done in production

- [MDN: Media Source Extensions API](https://developer.mozilla.org/en-US/docs/Web/API/Media_Source_Extensions_API) and [W3C Media Source Extensions](https://www.w3.org/TR/media-source-2/): how a web player appends segments to a media element
- [web.dev: Media Source Extensions basics](https://web.dev/articles/media-mse-basics): a walkthrough of appending and managing buffers
- [RFC 8216: HTTP Live Streaming](https://www.rfc-editor.org/rfc/rfc8216.html) and [Apple's HLS authoring specification](https://developer.apple.com/streaming/hls-authoring-specification-for-apple-devices.html): playlists, segments and bitrate ladders
- Huang et al., [A buffer-based approach to rate adaptation](https://yuba.stanford.edu/~nickm/papers/sigcomm2014-video.pdf): the BBA paper, measured on Netflix traffic
- Yin et al., [A control-theoretic approach for dynamic adaptive video streaming over HTTP](https://www.cs.cmu.edu/~xia/resources/Documents/Yin_sigcomm15.pdf): the MPC paper and its linear QoE metric
- [dash.js: ABR settings](https://dashif.org/dash.js/pages/usage/abr/settings.html) and [Shaka Player: network and buffering configuration](https://shaka-project.github.io/shaka-player/docs/api/tutorial-network-and-buffering-config.html): production ABR rules and buffer settings

## Interview angle

1. Why does a throughput-based ABR rule still stall? *Hint:* The measurement describes the last segment, and a large segment started just before the link drops outlasts the buffer; it stalled 18 times across the demo's 100 videos on a 60 s buffer. *Follow-up:* What does a safety margin cost?
2. How does a buffer-based rule choose a bitrate? *Hint:* From buffer occupancy alone: lowest rung under a reservoir, top rung over a cushion, linear between; with a 60 s buffer it had 0 stalls at 2452 kbps. *Follow-up:* What happens at startup, when the buffer is empty?
3. Why is a buffer-based rule a poor fit for low-latency live streams? *Hint:* A live buffer of a few seconds leaves nothing to steer by; with 12 s the demo's buffer-based rule stalled 188 times against 93. *Follow-up:* What would you use instead?
4. How do you measure video quality of experience? *Hint:* Combine bitrate, stalls, startup time and switches, as the MPC paper's linear score does, but it ignores data: with a 120 s buffer 23% of what an early leaver fetched was never watched. *Follow-up:* How would you collect these from real users (chapter 52)?
5. Why add hysteresis to bitrate switching? *Hint:* Frequent visible quality jumps are annoying; climb one rung at a time with headroom and drop quickly when the buffer is in danger (the first challenge). *Follow-up:* Why drop faster than you climb?
6. How far ahead should an on-demand player buffer? *Hint:* Up to 10 s stalled 110 times and 30 s 18; 60 s and 120 s stalled the same 18, all in the first 48 s and at the same moments whatever the cap. *Follow-up:* What would protect those first 48 seconds?
7. What does prefetching cost a viewer who leaves early? *Hint:* Every byte fetched past where they stop: 6.24 MB per early leaver with a 30 s buffer, 12.07 MB with 120 s; bound prefetch by bytes with least-recently-used eviction (the second challenge). *Follow-up:* How do you avoid prefetching at a bitrate you will not use?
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
