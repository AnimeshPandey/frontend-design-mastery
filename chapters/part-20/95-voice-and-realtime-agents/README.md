# 95 · Voice and Realtime Agents

> Level: L5 · Part 20 · Builds on: 28, 60, 27

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/95-voice-and-realtime-agents/). Bug cases on this topic: [Million-Row Export Without Freezing Chrome](https://frontendcasebook.com/csv-export-main-thread/), [Push-to-Talk vs Always-On Mic UX](https://frontendcasebook.com/voice-ui-push-to-talk/).
<!-- casebook:end -->

## The problem

The support agent gets a voice. Its answers now arrive as 20 ms packets of audio, and the network delivers them unevenly: most within 15 ms of each other, some up to 60 ms apart, and during congestion anything up to 150 ms. A client that plays each packet as it arrives stutters 65 times a minute. Meanwhile the user is talking too. They cough, they say "mm-hmm", the speaker's sound leaks back into the microphone, and sometimes they really do interrupt. A client that ignores the mic while the agent speaks makes an interrupting user wait more than 6 seconds on average; one that stops on any sound stops the agent 649 times when nobody meant it to. And after a real interruption, the agent's history still holds everything it meant to say, so it believes the user heard 15 more words than they did.

## How it works

![Diagram: mic and VAD, then jitter buffer, then barge-in](diagram.svg)

**A jitter buffer trades delay for smoothness.** `stream` sends 400 sentences of packets through a network that is usually fine and sometimes congested for a few sentences at a time. `play` schedules playback four ways. Playing on arrival has the least delay (105 ms from send to speaker) but every late packet is a gap: 64.8 glitches a minute. A fixed 60 ms buffer never moves its schedule, so it conceals every packet that misses it: 95.8 a minute. A fixed 200 ms buffer glitches 0 times but makes every word late, 256 ms on average, which users hear as a slow, unresponsive agent. The adaptive player sizes the buffer at the start of each sentence from the 97th percentile of recent delays (`target`), and grows it when a packet is late anyway: 4.7 glitches a minute at 132 ms. Browsers do this inside WebRTC; a client that receives audio over a WebSocket has to do it itself, in an `AudioWorklet` off the main thread (chapter 27).

**Barge-in is a detection problem.** `turns` gives 1,000 agent turns, 316 of them with a real interruption, plus echo, coughs and backchannels. `bargeIn` applies four policies. Ignoring the mic while the agent speaks handles none, and the user waits 6,249 ms on average for the agent to finish. Stopping on any sound without echo cancellation reacts in 30 ms but stops falsely 649 times, mostly on the agent's own voice. With echo cancellation, stopping after 200 ms of speech still stops 191 times on backchannels and coughs. Ducking the agent's volume after 150 ms and stopping only after 500 ms handles all 316, yields within 150 ms (the user hears the agent get quieter), and never stops falsely; the cost is 271 brief dips in volume for sounds that were not interruptions.

**Truncate to what was heard.** When the agent stops, its history must match what the user actually heard. `unheardMs` compares three choices over the 316 stops. Keeping the response as generated leaves the agent believing the user heard 14.9 words they never heard, 47 in the worst turn. Truncating to the audio the client received is barely better, 12.4 words, because a realtime API such as OpenAI's streams audio faster than real time and the client holds seconds of it unplayed. Truncating to the audio played, the position the client reports, leaves none; one realtime API takes it as `audio_end_ms` on a truncate event. Turning mic and playback events into duck, unduck and stop actions is challenge 1, and scheduling playout with the RFC 3550 jitter estimate is challenge 2.

## The code

- [`stream`, `PLAYERS`, `target`, `play`](voice-and-realtime-agents.ts): packet timing under congestion, and four ways to schedule playback
- [`turns`, `POLICIES`, `bargeIn`](voice-and-realtime-agents.ts): echo, coughs, backchannels and interruptions, and four barge-in policies
- [`HISTORIES`, `unheardMs`](voice-and-realtime-agents.ts): what the agent believes the user heard after a stop

## Run it

```bash
npx tsx chapters/part-20/95-voice-and-realtime-agents/demo.ts
npx vitest run 95-voice-and-realtime-agents
```

<!-- demo-output:start -->
```text
MODEL: a voice agent's answers arrive as 20 ms audio packets over a network that is sometimes congested, while the user's mic listens for interruptions
[1/3] 400 spoken sentences: how the client schedules playback
player                                                     glitches per minute  average delay, send to speaker
---------------------------------------------------------  -------------------  ------------------------------
play on arrival                                            64.8                 105 ms
fixed 60 ms buffer                                         95.8                 116 ms
fixed 200 ms buffer                                        0.0                  256 ms
adaptive: 97th percentile of recent delay, grow when late  4.7                  132 ms
[2/3] 1,000 agent turns: the user speaks while the agent is talking
policy                                                interruptions handled  average wait before the agent yields  false stops  false ducks
----------------------------------------------------  ---------------------  ------------------------------------  -----------  -----------
ignore the mic while the agent speaks                 0 of 316               6249 ms                               0            0
stop on any sound, no echo cancellation               185 of 316             30 ms                                 649          0
stop after 200 ms of speech, echo cancelled           269 of 316             200 ms                                191          0
duck after 150 ms, stop after 500 ms, echo cancelled  316 of 316             150 ms                                0            271
[3/3] After the stop: what the agent thinks the user heard
history after the stop                     unheard words the agent thinks were heard (average)  most in one turn  turns with 10 or more
-----------------------------------------  ---------------------------------------------------  ----------------  ---------------------
keep the response as generated             14.9                                                 47                193
truncate to the audio the client received  12.4                                                 35                179
truncate to the audio played               0.0                                                  0                 0

RESULT: playing packets as they arrive glitches 64.8 times a minute; a fixed 200 ms buffer glitches 0.0 times but adds delay to every word (256 ms); sizing the buffer from recent delays and growing it when a packet is late glitches 4.7 times at 132 ms.
        ignoring the mic makes interrupting users wait 6249 ms on average; stopping on any sound stops the agent falsely 649 times; ducking at 150 ms and stopping at 500 ms with echo cancellation yields in 150 ms with 0 false stops.
        after 316 stops, keeping the response as generated leaves the agent believing the user heard 14.9 words they never heard; truncating to the audio received still leaves 12.4; truncating to the audio played leaves none.
```
<!-- demo-output:end -->

## Trade-offs

Every millisecond of buffer is a millisecond of conversational delay, paid on every word, so start small and let the buffer grow. Growing the buffer mid-sentence is audible as a short pause; production jitter buffers stretch or compress audio slightly instead, which is more work but less noticeable. Echo cancellation in the browser (`echoCancellation` on `getUserMedia`) only promises to try, so keep a duration threshold as well. Ducking makes barge-in feel instant without committing to it, but a user who says "mm-hmm" often hears the agent dip often. Server-side voice activity detection sees the same audio with more compute, but adds a network round trip before the agent can stop; doing it in the client and telling the server is faster. A transport over WebRTC brings jitter buffering for free, at the cost of a more complex connection than a WebSocket (chapter 28). The Media Capture and Streams spec also requires echo cancellation to try to remove audio that arrives over WebRTC; for other audio the page plays, it only says it should.

**Model limits:** packets are never lost or reordered beyond what jitter causes, the network has two states, buffer sizes change only at sentence starts or by growing, every sound has a single known duration, stopping on any sound takes a fixed 30 ms, audio arrives at four times real time, and words are spoken at a fixed rate.

## How it's done in production

- [RFC 3550, section 6.4.1: interarrival jitter](https://www.rfc-editor.org/rfc/rfc3550.html#section-6.4.1): the running jitter estimate RTP receivers keep
- [WebRTC NetEq](https://webrtc.googlesource.com/src/+/refs/heads/main/modules/audio_coding/neteq/g3doc/index.md): the adaptive jitter buffer inside browsers' WebRTC audio
- [MDN: Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) and [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet): scheduling and processing audio off the main thread
- [MDN: echoCancellation](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints/echoCancellation): asking the browser to remove the speaker's sound from the mic
- [OpenAI Realtime API: conversation.item.truncate](https://developers.openai.com/api/reference/resources/realtime/client-events): telling the server how much of an answer's audio was played

## Interview angle

1. Why does a voice client need a jitter buffer? *Hint:* Packets arrive unevenly; without a buffer every late packet is a gap, here 64.8 a minute. *Follow-up:* Why did a fixed 60 ms buffer glitch even more?
2. How would you size a jitter buffer? *Hint:* From a high percentile of recent delays, growing when a packet is late; 4.7 glitches a minute at 132 ms against 0 at 256 ms for a fixed 200 ms buffer. *Follow-up:* When may the buffer shrink without the user hearing it?
3. What is barge-in, and why is it hard? *Hint:* Letting the user interrupt the agent; echo, coughs and backchannels look like speech. *Follow-up:* What does echo cancellation fix, and what does it not?
4. Why should the client duck the agent's volume before stopping it? *Hint:* Ducking at 150 ms feels instant, and stopping at 500 ms avoids false stops; it handled all 316 interruptions with none. *Follow-up:* What would you change for a user who backchannels a lot?
5. After an interruption, what should the agent's history contain? *Hint:* Only what was played; keeping everything left 14.9 unheard words. *Follow-up:* Why is "what the client received" not good enough?
6. Where should voice activity detection run? *Hint:* In the client for speed, with the server informed; a server round trip delays the stop. *Follow-up:* How do you keep the two in agreement?
7. WebRTC or WebSocket for a voice agent? *Hint:* WebRTC brings jitter buffering, and echo cancellation must try to remove its audio; a WebSocket is simpler but leaves buffering to you. *Follow-up:* What do you do on networks that block UDP?
8. Why process audio in an AudioWorklet? *Hint:* Audio must be fed every few milliseconds; the main thread stalls on rendering and garbage collection. *Follow-up:* How do the worklet and the main thread exchange data?

## Red flags

- Playing audio packets the moment they arrive
- A large fixed buffer "to be safe"
- Turning the mic off while the agent speaks
- Stopping the agent on any detected sound
- Leaving the full generated answer in history after an interruption
- Audio processing on the main thread

## Challenges

1. **`bargeInActions`**: turn agent playback events (`agentAudioStart`, `agentAudioEnd`, `played`) and mic events (`speechStart`, `speechEnd`) into duck, unduck and stop actions: thresholds count the overlap of speech with playback and fire only if the speech is still going when they are reached, a stop carries the last played position at or before it, and playback that ends while ducked unducks.
2. **`playoutSchedule`**: given packets in arrival order (possibly reordered or duplicated) and a target delay, anchor the schedule on the first packet to arrive, report how many packets play, which are late and which are lost, and compute the RFC 3550 interarrival jitter over the unique packets in arrival order.

```bash
npx vitest run --config vitest.challenges.config.ts 95-voice-and-realtime-agents
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-20/95-voice-and-realtime-agents).

## Go further

- [Chapter 27](../../part-06/27-web-workers/) (web workers): work off the main thread
- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): polling, SSE and WebSocket trade-offs
- [Chapter 60](../../part-15/60-adaptive-bitrate-and-media-pipeline/) (adaptive bitrate and media pipeline): buffering for video, where delay matters less
- [Chapter 94](../94-agent-observability-and-cost/) (agent observability and cost): tracing a voice turn like any other run
