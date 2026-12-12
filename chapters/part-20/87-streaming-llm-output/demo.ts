import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DEVICES, STRATEGIES, answer, createSseParser, naiveParse, onTheWire, schedule, simulateRender, stopAt, tokenize } from "./streaming-llm-output.js";

const rng = mulberry32(87);
const text = answer(rng);
const tokens = tokenize(text);
const chunks = schedule(rng, tokens);
const reads = onTheWire(rng, chunks);
const streamMs = chunks[chunks.length - 1]!.at;
section(`MODEL: a ${text.length}-character markdown answer streamed as ${tokens.length} tokens in ${chunks.length} network chunks over ${(streamMs / 1000).toFixed(1)} s, one SSE event per token`);

section("[1/3] Turning network reads back into events");
const naive = naiveParse(reads);
const parser = createSseParser();
const buffered = reads.flatMap((r) => parser.push(r)).map((d) => JSON.parse(d).delta as string);
table(
  ["parser", "events recovered", "parse failures", "text matches"],
  [
    ["JSON.parse on each read, split on blank lines", `${naive.deltas.length} of ${tokens.length}`, naive.failures, String(naive.deltas.join("") === text)],
    ["line buffer that carries partial lines to the next read", `${buffered.length} of ${tokens.length}`, 0, String(buffered.join("") === text)],
  ],
);

section("[2/3] Rendering the stream: parse the markdown and commit to the DOM (illustrative costs per device)");
const rows: (string | number)[][] = [];
const stats = Object.fromEntries(DEVICES.map((d) => [d.name, Object.fromEntries(STRATEGIES.map((s) => [s, simulateRender(chunks, d, s)]))]));
for (const d of DEVICES) {
  for (const s of STRATEGIES) {
    const r = stats[d.name]![s]!;
    rows.push([d.name, s, r.renders, r.charsParsed.toLocaleString("en-US"), `${Math.round(r.busyMs)} ms (${Math.round((r.busyMs / streamMs) * 100)}%)`, `${r.longestTaskMs.toFixed(1)} ms`, `${Math.round(r.lagMs)} ms`, r.rawFrames]);
  }
}
table(["device", "render", "renders", "characters parsed", "main thread busy (share of stream)", "longest task", "last token painted after arrival", "renders showing raw markdown"], rows);

section("[3/3] The user presses Stop 40% of the way through");
const stop = chunks[Math.floor(chunks.length * 0.4)]!.at;
const kept = stopAt(chunks, stop, false);
const aborted = stopAt(chunks, stop, true);
table(
  ["on Stop", "tokens still downloaded and parsed", "bytes after Stop"],
  [
    ["hide the output, keep reading", kept.tokensAfterStop, kept.bytesAfterStop.toLocaleString("en-US")],
    ["abort the fetch with an AbortController", aborted.tokensAfterStop, aborted.bytesAfterStop],
  ],
);

const low = stats["low-end phone"]!;
const mid = stats["mid-tier laptop"]!;
result([
  `splitting reads on blank lines loses ${tokens.length - naive.deltas.length} of ${tokens.length} events (${naive.failures} parse failures); a line buffer recovers all ${tokens.length}.`,
  `on a low-end phone, a render per token keeps the main thread busy for ${Math.round(low["per token"]!.busyMs).toLocaleString("en-US")} ms of the ${(streamMs / 1000).toFixed(1)} s stream (${Math.round((low["per token"]!.busyMs / streamMs) * 100)}%); one render per frame cuts it to ${Math.round(low["per frame"]!.busyMs).toLocaleString("en-US")} ms, and parsing only the open block to ${Math.round(low["per frame, incremental"]!.busyMs).toLocaleString("en-US")} ms (${low["per frame, incremental"]!.charsParsed.toLocaleString("en-US")} characters parsed instead of ${low["per token"]!.charsParsed.toLocaleString("en-US")}).`,
  `${mid["per frame"]!.rawFrames} of ${mid["per frame"]!.renders} frames on the laptop show raw markdown (an unclosed **, backtick or link); Stop without abort still downloads ${kept.tokensAfterStop} tokens.`,
]);
