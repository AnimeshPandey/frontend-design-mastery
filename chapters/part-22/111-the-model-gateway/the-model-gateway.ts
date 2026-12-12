import type { Rng } from "../../../lib/rng.js";

export type Call = { t: number; tenant: number; tokens: number };

export const TENANTS = 40;
export const NOISY = 0;
export const PROVIDER_TPS = 60_000;

// 10 minutes; tenant 0 sends three 80,000-token requests a second from minute 3 to minute 6.
export function traffic(rng: Rng): Call[] {
  const calls: Call[] = [];
  for (let t = 0; t < 600; t++) {
    for (let tenant = 0; tenant < TENANTS; tenant++) {
      if (tenant === NOISY && t >= 180 && t < 360) for (let k = 0; k < 3; k++) calls.push({ t, tenant, tokens: 80_000 });
      else if (rng.next() < 0.2) calls.push({ t, tenant, tokens: rng.int(500, 8_000) });
    }
  }
  return calls;
}

export const LIMIT = [
  { how: "no limit in the gateway", kind: "none" },
  { how: "one shared token bucket at the provider's limit", kind: "shared" },
  { how: "60 requests a minute per tenant", kind: "rpm" },
  { how: "a token bucket per tenant", kind: "tenant" },
] as const;
export type Limit = (typeof LIMIT)[number];

class Bucket {
  level: number;
  at = 0;
  constructor(
    readonly rate: number,
    readonly size: number,
  ) {
    this.level = size;
  }
  take(t: number, n: number) {
    this.level = Math.min(this.size, this.level + (t - this.at) * this.rate);
    this.at = t;
    if (this.level < n) return false;
    this.level -= n;
    return true;
  }
}

export function limit(calls: Call[], l: Limit) {
  const provider = new Bucket(PROVIDER_TPS, PROVIDER_TPS * 60);
  const shared = new Bucket(PROVIDER_TPS, PROVIDER_TPS * 60);
  const share = (PROVIDER_TPS / TENANTS) * 2;
  const tenants = Array.from({ length: TENANTS }, () => new Bucket(share, share * 60));
  const rpm = Array.from({ length: TENANTS }, () => new Bucket(1, 60));
  const r = { normalRejected: 0, normal: 0, noisyRejected: 0, noisy: 0, provider429: 0 };
  for (const c of calls) {
    const noisy = c.tenant === NOISY;
    noisy ? r.noisy++ : r.normal++;
    const gate = l.kind === "shared" ? shared.take(c.t, c.tokens) : l.kind === "rpm" ? rpm[c.tenant]!.take(c.t, 1) : l.kind === "tenant" ? tenants[c.tenant]!.take(c.t, c.tokens) : true;
    let ok = gate;
    if (gate && !provider.take(c.t, c.tokens)) {
      r.provider429++;
      ok = false;
    }
    if (!ok) noisy ? r.noisyRejected++ : r.normalRejected++;
  }
  return r;
}

export type Req = { t: number; seed: number };

export function requests(rng: Rng, n: number): Req[] {
  return Array.from({ length: n }, () => ({ t: rng.next() * 86_400, seed: rng.next() })).sort((a, b) => a.t - b.t);
}

// Three incidents where the primary fails 80% of calls; 1% of calls fail otherwise; the second provider fails 0.5%.
export const INCIDENTS = [
  [20_000, 21_800],
  [45_000, 47_400],
  [70_000, 70_600],
] as const;
export const inIncident = (t: number) => INCIDENTS.some(([a, b]) => t >= a && t < b);

export const FALLBACK = [
  { how: "call the primary; return its error", retries: 0, fallback: false, breaker: false },
  { how: "retry the primary 3 times, backing off 1, 2 and 4 s", retries: 3, fallback: false, breaker: false },
  { how: "fall back to a second provider after one failure", retries: 0, fallback: true, breaker: false },
  { how: "the same, skipping the primary for 60 s after 5 failures in 60 s", retries: 0, fallback: true, breaker: true },
] as const;
export type Fallback = (typeof FALLBACK)[number];

export const OK_SECONDS = 4;
export const FAIL_SECONDS = 1;

export function fallback(rng: Rng, rs: Req[], f: Fallback) {
  let failed = 0;
  let wasted = 0;
  let second = 0;
  const seconds: number[] = [];
  const recent: number[] = [];
  let openUntil = -1;
  for (const r of rs) {
    let s = 0;
    let done = false;
    const usePrimary = !(f.breaker && r.t < openUntil);
    if (usePrimary) {
      for (let a = 0; a <= f.retries && !done; a++) {
        if (a > 0) s += 2 ** (a - 1);
        const t = r.t + s;
        if (rng.next() >= (inIncident(t) ? 0.8 : 0.01)) {
          s += OK_SECONDS;
          done = true;
        } else {
          s += FAIL_SECONDS;
          wasted++;
          recent.push(t);
          while (recent.length && recent[0]! < t - 60) recent.shift();
          if (f.breaker && recent.length >= 5) openUntil = t + 60;
        }
      }
    }
    if (!done && f.fallback) {
      second++;
      if (rng.next() >= 0.005) {
        s += OK_SECONDS;
        done = true;
      } else s += FAIL_SECONDS;
    }
    if (!done) failed++;
    seconds.push(s);
  }
  seconds.sort((a, b) => a - b);
  return { failed, wasted, second, p95: seconds[Math.floor(seconds.length * 0.95)]! };
}

export type Stream = { first: number; tokens: number; leaves: number; midway: number };

// Output at 60 tokens a second, 30 bytes of SSE per token; 10% of people leave partway through.
export const TOKENS_PER_SECOND = 60;
export const BYTES_PER_TOKEN = 30;
export const PROXY_BUFFER = 8_192;

export function streams(rng: Rng, n: number): Stream[] {
  return Array.from({ length: n }, () => ({ first: 0.4 + rng.next() * 1.1, tokens: rng.int(200, 1_500), leaves: rng.next(), midway: rng.next() }));
}

export const STREAM = [
  { how: "the gateway waits for the whole answer", mode: "whole", cancel: false },
  { how: "a proxy in front buffers 8 KB at a time", mode: "buffered", cancel: false },
  { how: "no-transform, no proxy buffering, each event flushed", mode: "flushed", cancel: false },
  { how: "the same, cancelling the model call when the user leaves", mode: "flushed", cancel: true },
] as const;
export type StreamMode = (typeof STREAM)[number];

// ponytail: 30% of people who see nothing for 5 s leave then; real patience varies by task.
export function stream(ss: Stream[], m: StreamMode) {
  const ttft: number[] = [];
  let leftBlank = 0;
  let after = 0;
  for (const s of ss) {
    const end = s.first + s.tokens / TOKENS_PER_SECOND;
    const seen = m.mode === "whole" ? end : m.mode === "buffered" ? s.first + Math.min(s.tokens, PROXY_BUFFER / BYTES_PER_TOKEN) / TOKENS_PER_SECOND : s.first;
    ttft.push(seen);
    let leaveAt = Infinity;
    if (seen > 5 && s.leaves < 0.3) {
      leaveAt = 5;
      leftBlank++;
    } else if (s.leaves < 0.1) leaveAt = s.first + s.midway * (end - s.first);
    if (leaveAt < end && !m.cancel) after += Math.round((end - Math.max(leaveAt, s.first)) * TOKENS_PER_SECOND);
  }
  ttft.sort((a, b) => a - b);
  return { median: ttft[Math.floor(ttft.length / 2)]!, p95: ttft[Math.floor(ttft.length * 0.95)]!, leftBlankPer1000: (leftBlank / ss.length) * 1_000, afterPerRequest: after / ss.length };
}

export function tokenBucket({ rate, size }: { rate: number; size: number }) {
  if (!(rate > 0) || !(size > 0)) throw new RangeError("rate and size must be positive");
  let level = size;
  let last = -Infinity;
  const refill = (now: number) => {
    if (last === -Infinity) last = now;
    if (now > last) {
      level = Math.min(size, level + (now - last) * rate);
      last = now;
    }
  };
  return {
    take(now: number, cost: number): { ok: true; remaining: number } | { ok: false; retryAfter: number } {
      if (cost > size) throw new RangeError(`cost ${cost} is larger than the bucket`);
      refill(now);
      if (level >= cost) {
        level -= cost;
        return { ok: true, remaining: level };
      }
      return { ok: false, retryAfter: Math.round(((cost - level) / rate) * 1e9) / 1e9 };
    },
    settle(now: number, estimated: number, actual: number): number {
      refill(now);
      level = Math.min(size, level + estimated - actual);
      return level;
    },
  };
}

export type RoutedModel = { id: string; provider: string; context: number; inputPrice: number; outputPrice: number; latency: number; features: string[] };
export type RouteRequest = { inputTokens: number; maxOutput: number; prefer: "price" | "latency"; features?: string[]; allowed?: string[] };

export function route(models: RoutedModel[], req: RouteRequest, health: Record<string, { openUntil: number }>, now: number): string[] {
  const cost = (m: RoutedModel) => req.inputTokens * m.inputPrice + req.maxOutput * m.outputPrice;
  const fits = models
    .map((m, i) => ({ m, i }))
    .filter(({ m }) => m.context >= req.inputTokens + req.maxOutput && (req.features ?? []).every((f) => m.features.includes(f)) && (!req.allowed || req.allowed.includes(m.id)));
  if (!fits.length) throw new RangeError("no model fits this request");
  const key = ({ m }: { m: RoutedModel }) => (req.prefer === "price" ? [cost(m), m.latency] : [m.latency, cost(m)]);
  const open = ({ m }: { m: RoutedModel }) => ((health[m.provider]?.openUntil ?? -Infinity) > now ? 1 : 0);
  return fits
    .sort((a, b) => open(a) - open(b) || key(a)[0]! - key(b)[0]! || key(a)[1]! - key(b)[1]! || a.i - b.i)
    .map(({ m }) => m.id);
}
