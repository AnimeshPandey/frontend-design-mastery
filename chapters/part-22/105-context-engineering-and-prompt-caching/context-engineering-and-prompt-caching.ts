import type { Rng } from "../../../lib/rng.js";

// $ per million tokens; writes cost 1.25x (5 minutes) or 2x (1 hour), reads 0.1x.
export const PRICE = { input: 3, write5m: 3.75, write1h: 6, read: 0.3, output: 15 };
export const LOOKBACK = 20;
export const TOOLS = 6_000;
export const SYSTEM = 3_500;

export type Block = { id: string; tokens: number };
export type Usage = { read: number; write: number; input: number };

const fnv = (h: number, s: string) => {
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return Math.imul(h ^ 0x7c, 16777619) >>> 0;
};

// An entry exists only where a breakpoint wrote one; each breakpoint looks back 20 blocks for a live entry.
export function prefixCache(ttl: number) {
  const live = new Map<number, number>();
  return (at: number, blocks: Block[], breakpoints = [blocks.length - 1]): Usage => {
    const keys: number[] = [];
    const cum: number[] = [];
    let h = 2166136261;
    let total = 0;
    for (const b of blocks) {
      h = fnv(h, b.id);
      total += b.tokens;
      keys.push(h);
      cum.push(total);
    }
    let hit = -1;
    for (const bp of breakpoints)
      for (let i = bp; i > bp - LOOKBACK && i >= 0; i--)
        if ((live.get(keys[i]!) ?? -1) > at) {
          hit = Math.max(hit, i);
          break;
        }
    if (hit >= 0) live.set(keys[hit]!, at + ttl);
    for (const bp of breakpoints) live.set(keys[bp]!, at + ttl);
    const cached = cum[Math.max(...breakpoints)]!;
    const read = hit >= 0 ? cum[hit]! : 0;
    return { read, write: cached - read, input: total - cached };
  };
}

export const cost = (u: Usage, ttl = 300) => (u.read * PRICE.read + u.write * (ttl > 300 ? PRICE.write1h : PRICE.write5m) + u.input * PRICE.input) / 1e6;
export const ttftMs = (u: Usage) => 200 + (u.write + u.input) * 0.08 + u.read * 0.008;

export type Turn = { gap: number; user: number; doc: number; reply: number };
export function conversations(rng: Rng, n: number): Turn[][] {
  return Array.from({ length: n }, () =>
    Array.from({ length: rng.int(4, 20) }, () => ({
      gap: rng.next() < 0.15 ? rng.int(360, 2_400) : rng.int(5, 90),
      user: rng.int(150, 500),
      doc: rng.next() < 0.25 ? rng.int(2_000, 6_000) : 0,
      reply: rng.int(300, 900),
    })),
  );
}

export const LAYOUTS = [
  "no caching",
  "the current time at the top of the system prompt",
  "tools listed in a new order on 30% of requests",
  "stable prefix, the time in the latest message",
  "stable prefix, 1-hour cache",
] as const;
export type Layout = (typeof LAYOUTS)[number];

export function layout(rng: Rng, convs: Turn[][], how: Layout) {
  const ttl = how === LAYOUTS[4] ? 3_600 : 300;
  let read = 0;
  let total = 0;
  let dollars = 0;
  const ttfts: number[] = [];
  for (const conv of convs) {
    const cache = prefixCache(ttl);
    const history: Block[] = [];
    let at = 0;
    let order = 0;
    conv.forEach((turn, k) => {
      at += turn.gap;
      if (how === LAYOUTS[2] && k > 0 && rng.next() < 0.3) order++;
      history.push({ id: `user${k}`, tokens: turn.user + turn.doc });
      const blocks = [{ id: `tools/${order}`, tokens: TOOLS }, { id: how === LAYOUTS[1] ? `system@${at}` : "system", tokens: SYSTEM }, ...history];
      const size = blocks.reduce((s, b) => s + b.tokens, 0);
      const u = how === LAYOUTS[0] ? { read: 0, write: 0, input: size } : cache(at, blocks);
      read += u.read;
      total += size;
      dollars += cost(u, ttl);
      ttfts.push(ttftMs(u));
      history.push({ id: `reply${k}`, tokens: turn.reply });
    });
  }
  ttfts.sort((a, b) => a - b);
  return { readShare: read / total, dollarsPer1000: (dollars / convs.length) * 1_000, p50: ttfts[Math.floor(ttfts.length / 2)]!, p95: ttfts[Math.floor(ttfts.length * 0.95)]! };
}

export const BUDGET = 30_000;
export const WINDOW = 200_000;
// ponytail: linear context rot; real degradation varies by model and task.
export const quality = (tokens: number) => 1 - (0.3 * tokens) / WINDOW;

export type Item = { tokens: number; summary: number; relevance: number; needed: boolean; summaryKeeps: boolean };
export function histories(rng: Rng, n: number, length = 80): Item[][] {
  return Array.from({ length: n }, () => {
    const items = Array.from({ length }, () => {
      const r = rng.next();
      const tokens = r < 0.5 ? rng.int(100, 800) : r < 0.8 ? rng.int(500, 6_000) : rng.int(1_500, 8_000);
      return { tokens, summary: Math.max(40, Math.round(tokens * 0.1)), relevance: 0, needed: false, summaryKeeps: rng.next() < 0.6 };
    });
    let needed = 0;
    while (needed < 3) {
      const it = items[rng.int(0, length - 1)]!;
      if (!it.needed) (it.needed = true), needed++;
    }
    for (const it of items) it.relevance = (it.needed ? 0.35 : 0.15) + (0.45 * (rng.next() + rng.next() + rng.next())) / 3;
    return items;
  });
}

export const PACKING = ["everything, no budget", "newest first", "most relevant first", "most relevant in full, the rest as summaries"] as const;
export type Packing = (typeof PACKING)[number];
export type As = "full" | "summary" | null;

export function pack(items: Item[], how: Packing, budget = BUDGET): As[] {
  const as: As[] = items.map(() => (how === PACKING[0] ? "full" : null));
  let used = 0;
  const byRelevance = items.map((_, i) => i).sort((a, b) => items[b]!.relevance - items[a]!.relevance);
  if (how === PACKING[1])
    for (let i = items.length - 1; i >= 0 && used + items[i]!.tokens <= budget; i--) (as[i] = "full"), (used += items[i]!.tokens);
  if (how === PACKING[2])
    for (const i of byRelevance) if (used + items[i]!.tokens <= budget) (as[i] = "full"), (used += items[i]!.tokens);
  if (how === PACKING[3]) {
    for (const i of byRelevance) if (used + items[i]!.summary <= budget * 0.4) (as[i] = "summary"), (used += items[i]!.summary);
    for (const i of byRelevance) {
      const extra = items[i]!.tokens - (as[i] === "summary" ? items[i]!.summary : 0);
      if (used + extra <= budget) (as[i] = "full"), (used += extra);
    }
  }
  return as;
}

export function packing(hs: Item[][], how: Packing) {
  let correct = 0;
  let tokens = 0;
  for (const items of hs) {
    const as = pack(items, how);
    const sent = TOOLS + SYSTEM + items.reduce((s, it, i) => s + (as[i] === "full" ? it.tokens : as[i] === "summary" ? it.summary : 0), 0);
    const present = items.every((it, i) => !it.needed || as[i] === "full" || (as[i] === "summary" && it.summaryKeeps));
    if (present) correct += quality(sent);
    tokens += sent;
  }
  return { correct: correct / hs.length, tokens: tokens / hs.length, dollarsPer1000: ((tokens / hs.length) * PRICE.input) / 1e3 };
}

export type Step = { call: number; result: number };
export function agentRuns(rng: Rng, n: number, steps = 60): Step[][] {
  return Array.from({ length: n }, () =>
    Array.from({ length: steps }, () => ({ call: rng.int(80, 200), result: rng.next() < 0.3 ? rng.int(4_000, 15_000) : rng.int(200, 1_500) })),
  );
}

export const CLEARING = ["keep everything, compact at 180,000 tokens", "clear results older than 5 steps, every step", "clear all but the last 5 results past 100,000 tokens"] as const;
export type Clearing = (typeof CLEARING)[number];
const KEEP = 5;

export function agentRun(steps: Step[], how: Clearing) {
  const cache = prefixCache(300);
  let history: Block[] = [{ id: "task", tokens: 800 }];
  let read = 0;
  let total = 0;
  let dollars = 0;
  let peak = 0;
  let compactions = 0;
  const send = (at: number) => {
    const blocks = [{ id: "tools", tokens: TOOLS }, { id: "system", tokens: SYSTEM }, ...history];
    const u = cache(at, blocks, [1, blocks.length - 1]);
    const size = u.read + u.write + u.input;
    read += u.read;
    total += size;
    dollars += cost(u);
    peak = Math.max(peak, size);
    return size;
  };
  const clear = (keepFrom: number) =>
    (history = history.map((b) => {
      const k = /^result(\d+)$/.exec(b.id);
      return k && Number(k[1]) < keepFrom ? { id: `${b.id}:cleared`, tokens: 30 } : b;
    }));
  steps.forEach((s, k) => {
    const size = send(k * 20);
    if (how === CLEARING[0] && size + s.call + s.result > 180_000) {
      dollars += (5_000 * PRICE.output) / 1e6;
      history = [{ id: `summary${k}`, tokens: 5_000 }];
      compactions++;
    }
    history.push({ id: `call${k}`, tokens: s.call }, { id: `result${k}`, tokens: s.result });
    if (how === CLEARING[1]) clear(k + 1 - KEEP);
    if (how === CLEARING[2] && size + s.call + s.result > 100_000) clear(k + 1 - KEEP);
  });
  return { dollars, peak, readShare: read / total, compactions };
}

export function agent(runs: Step[][], how: Clearing) {
  const r = runs.map((s) => agentRun(s, how));
  const avg = (f: (x: (typeof r)[number]) => number) => r.reduce((s, x) => s + f(x), 0) / r.length;
  return { dollars: avg((x) => x.dollars), peak: Math.max(...r.map((x) => x.peak)), readShare: avg((x) => x.readShare), compactions: avg((x) => x.compactions) };
}

export type CacheBlock = { id: string; tokens: number; breakpoint?: boolean };
export type CacheRequest = { at: number; ttl?: number; blocks: CacheBlock[] };

export function cacheUsage(requests: CacheRequest[], { minTokens = 1_024 } = {}): Usage[] {
  const live = new Map<string, number>();
  return requests.map(({ at, ttl = 300, blocks }) => {
    const bps = blocks.flatMap((b, i) => (b.breakpoint ? [i] : []));
    if (bps.length > 4) throw new RangeError(`${bps.length} breakpoints; the limit is 4`);
    const keys: string[] = [];
    const cum: number[] = [];
    blocks.forEach((b, i) => {
      keys.push(`${keys[i - 1] ?? ""}\u0000${b.id}:${b.tokens}`);
      cum.push((cum[i - 1] ?? 0) + b.tokens);
    });
    const total = cum.at(-1) ?? 0;
    const renew = (i: number) => live.set(keys[i]!, Math.max(live.get(keys[i]!) ?? 0, at + ttl));
    let read = 0;
    for (const bp of bps)
      for (let i = bp; i >= Math.max(0, bp - 19); i--)
        if ((live.get(keys[i]!) ?? -1) > at) {
          read = Math.max(read, cum[i]!);
          renew(i);
          break;
        }
    const eligible = bps.filter((i) => cum[i]! >= minTokens);
    eligible.forEach(renew);
    const write = Math.max(0, (eligible.length ? cum[eligible.at(-1)!]! : 0) - read);
    return { read, write, input: total - read - write };
  });
}

export type PackItem = { id: string; tokens: number; value: number; summary?: { tokens: number; value: number }; pinned?: boolean };

export function packContext(items: PackItem[], budget: number) {
  const pinned = items.reduce((s, it) => s + (it.pinned ? it.tokens : 0), 0);
  if (pinned > budget) throw new RangeError(`pinned items need ${pinned} tokens; the budget is ${budget}`);
  let best = new Float64Array(budget + 1).fill(-Infinity);
  best[0] = 0;
  const picks: Int8Array[] = [];
  for (const it of items) {
    const options: [number, number, number][] = it.pinned ? [[it.tokens, it.value, 1]] : [[0, 0, 0], [it.tokens, it.value, 1]];
    if (it.summary && !it.pinned) options.push([it.summary.tokens, it.summary.value, 2]);
    const next = new Float64Array(budget + 1).fill(-Infinity);
    const pick = new Int8Array(budget + 1);
    for (let t = 0; t <= budget; t++)
      for (const [cost, value, kind] of options)
        if (t >= cost && best[t - cost]! + value > next[t]!) {
          next[t] = best[t - cost]! + value;
          pick[t] = kind;
        }
    best = next;
    picks.push(pick);
  }
  let tokens = 0;
  for (let t = 1; t <= budget; t++) if (best[t]! > best[tokens]! + 1e-9) tokens = t;
  const value = Math.round(best[tokens]! * 1e9) / 1e9;
  const chosen: { id: string; as: "full" | "summary" }[] = [];
  for (let i = items.length - 1, t = tokens; i >= 0; i--) {
    const it = items[i]!;
    const kind = picks[i]![t];
    if (kind === 1) (chosen.push({ id: it.id, as: "full" }), (t -= it.tokens));
    if (kind === 2) (chosen.push({ id: it.id, as: "summary" }), (t -= it.summary!.tokens));
  }
  return { chosen: chosen.reverse(), tokens, value };
}
