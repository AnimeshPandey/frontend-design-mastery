/**
 * Hydration model: server HTML checksum vs client render; mismatch counter.
 */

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
