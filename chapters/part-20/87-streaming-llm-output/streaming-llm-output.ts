import type { Rng } from "../../../lib/rng.js";

const WORDS = ["the", "cache", "renders", "a", "stream", "of", "tokens", "while", "user", "reads", "each", "frame", "browser", "paints", "only", "what", "changed", "since", "last", "commit", "and", "model", "keeps", "writing"];

export function answer(rng: Rng, paragraphs = 16): string {
  const sentence = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      const w = WORDS[rng.int(0, WORDS.length - 1)]!;
      const r = rng.next();
      return i > 0 && r < 0.08 ? `**${w}**` : i > 0 && r < 0.14 ? `\`${w}\`` : w;
    }).join(" ") + ".";
  const out = ["## Answer"];
  for (let p = 0; p < paragraphs; p++) {
    out.push(Array.from({ length: rng.int(2, 4) }, () => sentence(rng.int(8, 16))).join(" "));
    if (p % 5 === 1) out.push(`See [the ${WORDS[rng.int(0, WORDS.length - 1)]} guide](https://example.com/docs/${p}) for details.`);
    if (p === 2) out.push(Array.from({ length: 4 }, () => `- ${sentence(rng.int(4, 8))}`).join("\n"));
    if (p === 4 || p === 11) out.push("```ts\nconst stream = await fetch(url);\n\nfor await (const chunk of stream.body) render(chunk);\n```");
  }
  return out.join("\n\n");
}

// Markup characters arrive as their own tokens, as with real subword tokenizers.
export const tokenize = (text: string): string[] => text.match(/\s*(?:```|\*\*|`|\]\(|[[\]()]|[^\s*`[\]()]+|\*)/g) ?? [];

export type NetworkChunk = { at: number; tokens: string[] };

export function schedule(rng: Rng, tokens: string[]): NetworkChunk[] {
  const out: NetworkChunk[] = [];
  let at = 300;
  for (let i = 0; i < tokens.length; ) {
    const n = Math.min(rng.int(1, 6), tokens.length - i);
    out.push({ at, tokens: tokens.slice(i, i + n) });
    i += n;
    at += rng.int(15, 65);
  }
  return out;
}

export const frame = (delta: string) => `data: ${JSON.stringify({ delta })}\n\n`;

// Network reads end at arbitrary byte offsets, so SSE frames straddle reads.
export function onTheWire(rng: Rng, chunks: NetworkChunk[]): string[] {
  const body = chunks.map((c) => c.tokens.map(frame).join(""));
  const reads: string[] = [];
  let carry = "";
  body.forEach((text, i) => {
    const all = carry + text;
    const cut = i === body.length - 1 ? all.length : Math.max(1, all.length - rng.int(0, 30));
    reads.push(all.slice(0, cut));
    carry = all.slice(cut);
  });
  return reads;
}

export function naiveParse(reads: string[]): { deltas: string[]; failures: number } {
  const deltas: string[] = [];
  let failures = 0;
  for (const read of reads) {
    for (const part of read.split("\n\n")) {
      if (!part) continue;
      try {
        deltas.push(JSON.parse(part.replace(/^data: /, "")).delta);
      } catch {
        failures++;
      }
    }
  }
  return { deltas, failures };
}

export function createSseParser() {
  let buffer = "";
  let data: string[] = [];
  return {
    push(read: string): string[] {
      buffer += read;
      const out: string[] = [];
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        if (line === "") {
          if (data.length) out.push(data.join("\n"));
          data = [];
        } else if (line.startsWith("data:")) data.push(line.slice(line.startsWith("data: ") ? 6 : 5));
      }
      return out;
    },
  };
}

export function blocks(text: string): { done: string[]; open: string } {
  const done: string[] = [];
  let start = 0;
  let inFence = false;
  let i = 0;
  while (i < text.length) {
    const end = text.indexOf("\n", i);
    const line = text.slice(i, end < 0 ? text.length : end);
    if (line.startsWith("```")) inFence = !inFence;
    if (end < 0) break;
    if (!inFence && text.startsWith("\n\n", end)) {
      done.push(text.slice(start, end));
      start = end + 2;
      i = start;
    } else i = end + 1;
  }
  return { done, open: text.slice(start) };
}

export function rawMarkersVisible(text: string): boolean {
  const { open } = blocks(text);
  if (open.startsWith("```")) return false;
  const ticks = open.match(/`/g)?.length ?? 0;
  const bold = open.match(/\*\*/g)?.length ?? 0;
  return ticks % 2 === 1 || bold % 2 === 1 || /\[[^\]]*$|\]\([^)]*$/.test(open);
}

export type Device = { name: string; parseMsPerChar: number; commitMs: number };
export const DEVICES: Device[] = [
  { name: "mid-tier laptop", parseMsPerChar: 0.0004, commitMs: 1.5 },
  { name: "low-end phone", parseMsPerChar: 0.0016, commitMs: 6 },
];

export type Strategy = "per token" | "per frame" | "per frame, incremental";
export const STRATEGIES: Strategy[] = ["per token", "per frame", "per frame, incremental"];

export type RenderStats = { renders: number; charsParsed: number; busyMs: number; longestTaskMs: number; lagMs: number; rawFrames: number };

export function simulateRender(chunks: NetworkChunk[], device: Device, strategy: Strategy, frameMs = 1000 / 60): RenderStats {
  const arrivals: { at: number; text: string }[] = [];
  let text = "";
  for (const c of chunks) for (const t of c.tokens) arrivals.push({ at: c.at, text: (text += t) });
  const lastArrival = arrivals[arrivals.length - 1]!.at;
  const s: RenderStats = { renders: 0, charsParsed: 0, busyMs: 0, longestTaskMs: 0, lagMs: 0, rawFrames: 0 };
  let free = 0;
  let frozen = 0;
  const render = (start: number, shown: string) => {
    const parsed = strategy === "per frame, incremental" ? shown.length - frozen : shown.length;
    if (strategy === "per frame, incremental") frozen = shown.length - blocks(shown).open.length;
    const ms = parsed * device.parseMsPerChar + device.commitMs;
    s.renders++;
    s.charsParsed += parsed;
    s.busyMs += ms;
    s.longestTaskMs = Math.max(s.longestTaskMs, ms);
    if (rawMarkersVisible(shown)) s.rawFrames++;
    free = start + ms;
  };
  if (strategy === "per token") {
    for (const a of arrivals) render(Math.max(a.at, free), a.text);
  } else {
    let k = -1;
    while (k < arrivals.length - 1) {
      const f = Math.ceil(Math.max(free, arrivals[k + 1]!.at) / frameMs) * frameMs;
      let j = k + 1;
      while (j + 1 < arrivals.length && arrivals[j + 1]!.at <= f) j++;
      render(f, arrivals[j]!.text);
      k = j;
    }
  }
  s.lagMs = free - lastArrival;
  return s;
}

export function stopAt(chunks: NetworkChunk[], stopMs: number, abort: boolean): { tokensAfterStop: number; bytesAfterStop: number } {
  if (abort) return { tokensAfterStop: 0, bytesAfterStop: 0 };
  const late = chunks.filter((c) => c.at > stopMs).flatMap((c) => c.tokens);
  return { tokensAfterStop: late.length, bytesAfterStop: late.reduce((n, t) => n + frame(t).length, 0) };
}

export function parseSse(reads: string[]): { events: { type: string; data: string; id: string }[]; retry: number | null } {
  const events: { type: string; data: string; id: string }[] = [];
  let retry: number | null = null;
  let lastId = "";
  let type = "";
  let data = "";
  let text = reads.join("");
  if (text.startsWith("﻿")) text = text.slice(1);
  const lines = text.split(/\r\n|\r|\n/);
  lines.pop();
  for (const line of lines) {
    if (line === "") {
      if (data !== "") events.push({ type: type || "message", data: data.slice(0, -1), id: lastId });
      data = "";
      type = "";
      continue;
    }
    if (line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "data") data += value + "\n";
    else if (field === "event") type = value;
    else if (field === "id" && !value.includes("\0")) lastId = value;
    else if (field === "retry" && /^\d+$/.test(value)) retry = Number(value);
  }
  return { events, retry };
}

export function guardTail(text: string): { shown: string; held: string } {
  const { open } = blocks(text);
  if (open.startsWith("```")) return { shown: text, held: "" };
  const base = text.length - open.length;
  const cuts: number[] = [];
  const bold = [...open.matchAll(/\*\*/g)].map((m) => m.index!);
  if (bold.length % 2) cuts.push(bold[bold.length - 1]!);
  const ticks = [...open.matchAll(/`/g)].map((m) => m.index!);
  if (ticks.length % 2) cuts.push(ticks[ticks.length - 1]!);
  const link = /\[[^\]]*(\]\([^)]*)?$/.exec(open);
  if (link) cuts.push(link.index);
  if (!cuts.length) return { shown: text, held: "" };
  const at = base + Math.min(...cuts);
  return { shown: text.slice(0, at), held: text.slice(at) };
}
