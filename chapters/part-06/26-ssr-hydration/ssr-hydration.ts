/**
 * Hydration model: server HTML checksum vs client render; mismatch counter.
 */

import type { Rng } from "../../../lib/rng.js";
export type RenderFn = (props: Record<string, unknown>) => string;

export type HydrationResult = {
  mismatches: number;
  threw: boolean;
  error?: string;
  serverHtml: string;
  clientHtml: string;
};

export type HydrationModel = {
  hydrate(serverHtml: string, clientRender: RenderFn, props: Record<string, unknown>): HydrationResult;
  checksum(html: string): string;
  mismatchCount(): number;
  reset(): void;
};

function simpleChecksum(html: string): string {
  let h = 2166136261;
  for (let i = 0; i < html.length; i++) {
    h ^= html.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

/** Compare tag text nodes roughly for mismatch counting. */
function countMismatches(server: string, client: string): number {
  if (server === client) return 0;
  // Split into tokens of text between tags for a coarse count.
  const tokenize = (s: string) =>
    s
      .replace(/<[^>]+>/g, "|")
      .split("|")
      .map((t) => t.trim())
      .filter(Boolean);
  const a = tokenize(server);
  const b = tokenize(client);
  const n = Math.max(a.length, b.length);
  let mismatches = 0;
  for (let i = 0; i < n; i++) {
    if ((a[i] ?? "") !== (b[i] ?? "")) mismatches++;
  }
  // Structure mismatch (different length) always at least 1.
  if (mismatches === 0 && server !== client) return 1;
  return mismatches;
}

export function createHydrationModel(opts?: {
  throwOnMismatch?: boolean;
}): HydrationModel {
  let total = 0;
  const throwOnMismatch = opts?.throwOnMismatch ?? false;

  return {
    checksum: simpleChecksum,
    mismatchCount: () => total,
    reset() {
      total = 0;
    },
    hydrate(serverHtml, clientRender, props) {
      let clientHtml = "";
      let threw = false;
      let error: string | undefined;
      try {
        clientHtml = clientRender(props);
      } catch (e) {
        threw = true;
        error = e instanceof Error ? e.message : String(e);
        return { mismatches: 0, threw, error, serverHtml, clientHtml };
      }
      const mismatches = countMismatches(serverHtml, clientHtml);
      total += mismatches;
      if (mismatches > 0 && throwOnMismatch) {
        threw = true;
        error = `hydration mismatch: ${mismatches}`;
      }
      return { mismatches, threw, error, serverHtml, clientHtml };
    },
  };
}

/** Unsafe render that embeds Date.now() — causes SSR/client mismatch. */
export function renderWithNow(label: string, now: () => number): string {
  return `<div>${label}:${now()}</div>`;
}

/** Stable render with fixed clock / seed. */
export function renderStable(label: string, value: string | number): string {
  return `<div>${label}:${value}</div>`;
}

export const RENDER_MODES = [
  { how: "client-side rendering", serverRendered: false, serverMs: 150, htmlKB: 5, jsKB: 400, workMs: 200 },
  { how: "server rendering per request", serverRendered: true, serverMs: 150, htmlKB: 60, jsKB: 400, workMs: 300 },
  { how: "static page built ahead, from the edge", serverRendered: true, serverMs: 0, htmlKB: 60, jsKB: 400, workMs: 300 },
  { how: "server rendering, JavaScript only for islands", serverRendered: true, serverMs: 150, htmlKB: 60, jsKB: 60, workMs: 60 },
] as const;
export type RenderMode = (typeof RENDER_MODES)[number];
export type Visit = { rttMs: number; cpu: number; tapAfterMs: number };

// cpu is how many times slower than the fastest phone; the first tap comes about 1.5 s after the content shows.
export function visits(rng: Rng, n: number): Visit[] {
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  return Array.from({ length: n }, () => ({ rttMs: 50 + exp(100), cpu: 1 + 3 * rng.next(), tapAfterMs: exp(1500) }));
}

export const MS_PER_KB = 4;
const DATA_KB = 20;

// workMs is hydration for server-rendered pages and the first render for client-side rendering, on the fastest phone.
export function loadTimeline(v: Visit, m: RenderMode) {
  const ttfb = v.rttMs + (m.serverRendered ? m.serverMs : 0);
  const htmlDone = ttfb + m.htmlKB * MS_PER_KB;
  const jsDone = ttfb + v.rttMs + m.jsKB * MS_PER_KB + m.jsKB * v.cpu;
  if (!m.serverRendered) {
    const lcp = Math.max(jsDone, htmlDone) + v.rttMs + m.serverMs + DATA_KB * MS_PER_KB + m.workMs * v.cpu;
    return { lcp, tti: lcp };
  }
  return { lcp: htmlDone, tti: Math.max(jsDone, htmlDone) + m.workMs * v.cpu };
}

export function renderModeRun(vs: Visit[], m: RenderMode) {
  const p75 = (xs: number[]) => Math.round([...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.75)]!);
  const t = vs.map((v) => loadTimeline(v, m));
  const dead = vs.filter((v, i) => t[i]!.lcp + v.tapAfterMs < t[i]!.tti).length;
  return { lcpP75: p75(t.map((x) => x.lcp)), ttiP75: p75(t.map((x) => x.tti)), deadTapPct: Math.round((1000 * dead) / vs.length) / 10 };
}

export function createStreamingHydration() {
  const chunks: string[] = [];
  return {
    pushChunk(html: string) {
      chunks.push(html);
    },
    flushed: () => chunks.join(""),
    chunkCount: () => chunks.length,
  };
}

export function createSelectiveHydration() {
  const queue: { id: string; priority: number; seq: number }[] = [];
  let seq = 0;
  return {
    register(id: string, opts: { priority: number }) {
      queue.push({ id, priority: opts.priority, seq: seq++ });
    },
    interact(id: string) {
      const island = queue.find((q) => q.id === id);
      if (island) island.priority = -Infinity;
    },
    next(): string | undefined {
      queue.sort((a, b) => a.priority - b.priority || a.seq - b.seq);
      return queue.shift()?.id;
    },
  };
}
