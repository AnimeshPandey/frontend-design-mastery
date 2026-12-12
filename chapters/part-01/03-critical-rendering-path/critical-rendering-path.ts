/**
 * Minimal CRP simulator: HTML parse, render-blocking CSS/JS, first contentful paint.
 */

export type ResourceType = "html" | "css" | "js" | "img" | "font";

export type Resource = {
  url: string;
  type: ResourceType;
  /** When download starts (ms from navigation). */
  startMs: number;
  durationMs: number;
  /** Scripts only: blocking pauses parse; async/defer do not delay FCP the same way. */
  scriptMode?: "blocking" | "async" | "defer";
};

export type CrpEvent = { timeMs: number; name: string };

export type CrpTimeline = {
  events: CrpEvent[];
  /** First contentful paint — blocked by CSSOM of render-blocking CSS. */
  fcpMs: number;
  domContentLoadedMs: number;
  parseEndMs: number;
};

function endOf(r: Resource): number {
  return r.startMs + r.durationMs;
}

/**
 * Rules (simplified, deterministic):
 * - HTML starts parse at html.startMs; parse duration = html.durationMs plus blocking JS pauses.
 * - Render-blocking CSS (all CSS here) must finish before FCP.
 * - Blocking JS pauses HTML parse for its full download+exec window.
 * - async JS does not block parse or FCP; defer runs after parseEnd.
 * - FCP = max(parseEnd, last blocking CSS end). Images/fonts do not block FCP here.
 */
export function simulateCrp(resources: Resource[]): CrpTimeline {
  const html = resources.find((r) => r.type === "html");
  if (!html) throw new Error("simulateCrp requires an html resource");

  const events: CrpEvent[] = [];
  const push = (timeMs: number, name: string) => {
    events.push({ timeMs, name });
  };

  let parseCursor = html.startMs;
  push(parseCursor, "html-parse-start");

  const css = resources.filter((r) => r.type === "css");
  const scripts = resources.filter((r) => r.type === "js");
  const blockingScripts = scripts
    .filter((r) => (r.scriptMode ?? "blocking") === "blocking")
    .sort((a, b) => a.startMs - b.startMs);

  // Blocking scripts discovered during parse pause the parser until they finish.
  let parseWorkLeft = html.durationMs;
  for (const js of blockingScripts) {
    const workUntilDiscovery = Math.min(parseWorkLeft, Math.max(0, js.startMs - parseCursor));
    parseCursor += workUntilDiscovery;
    parseWorkLeft -= workUntilDiscovery;
    const wait = Math.max(0, endOf(js) - parseCursor);
    if (wait > 0) {
      parseCursor += wait;
      push(parseCursor, `blocking-js-done:${js.url}`);
    }
  }
  parseCursor += parseWorkLeft;
  const parseEndMs = parseCursor;
  push(parseEndMs, "html-parse-end");

  for (const c of css) {
    push(endOf(c), `css-ready:${c.url}`);
  }

  const lastCssEnd = css.length === 0 ? parseEndMs : Math.max(...css.map(endOf));
  const fcpMs = Math.max(parseEndMs, lastCssEnd);
  push(fcpMs, "fcp");

  for (const js of scripts.filter((r) => r.scriptMode === "defer")) {
    const runAt = Math.max(parseEndMs, endOf(js));
    push(runAt, `defer-js:${js.url}`);
  }
  for (const js of scripts.filter((r) => r.scriptMode === "async")) {
    push(endOf(js), `async-js:${js.url}`);
  }

  const domContentLoadedMs = Math.max(
    parseEndMs,
    ...scripts.filter((r) => r.scriptMode === "defer").map((r) => Math.max(parseEndMs, endOf(r))),
    0,
  );
  push(domContentLoadedMs, "domcontentloaded");

  events.sort((a, b) => a.timeMs - b.timeMs || a.name.localeCompare(b.name));
  return { events, fcpMs, domContentLoadedMs, parseEndMs };
}

export const NETWORKS = [
  { name: "fast 4G", rttMs: 40, kbPerMs: 1.25 },
  { name: "slow 4G", rttMs: 150, kbPerMs: 0.2 },
] as const;
export type Network = { name: string; rttMs: number; kbPerMs: number };

export const CSS_PLANS = [
  { how: "one 180 KB stylesheet for the whole site", htmlKb: 30, cssKb: 180, thirdPartyKb: 0 },
  { how: "a 40 KB stylesheet per route", htmlKb: 30, cssKb: 40, thirdPartyKb: 0 },
  { how: "14 KB of critical CSS inlined, the rest loaded later", htmlKb: 44, cssKb: 0, thirdPartyKb: 0 },
  { how: "inlined, plus a synchronous 90 KB third-party script in the head", htmlKb: 44, cssKb: 0, thirdPartyKb: 90 },
] as const;
export type CssPlan = (typeof CSS_PLANS)[number];

export const SCRIPT_RUN_MS = 150;

// A new origin costs DNS, TCP and TLS round trips before the request's own.
export function firstPaint(p: CssPlan, n: Network) {
  const ttfb = 4 * n.rttMs;
  const html = ttfb + p.htmlKb / n.kbPerMs;
  const css = p.cssKb ? ttfb + n.rttMs + p.cssKb / n.kbPerMs : 0;
  const thirdParty = p.thirdPartyKb ? ttfb + 4 * n.rttMs + p.thirdPartyKb / n.kbPerMs + SCRIPT_RUN_MS : 0;
  return Math.round(Math.max(html, css, thirdParty));
}

export type Preload = { url: string; as: "style" | "script" | "font" | "image"; startMs: number };

export function simulateCrpWithPreload(resources: Resource[], preloads: Preload[]): CrpTimeline {
  return simulateCrp(
    resources.map((r) => {
      const hint = preloads.find((p) => p.url === r.url);
      return hint ? { ...r, startMs: Math.min(r.startMs, hint.startMs) } : r;
    }),
  );
}

export function simulateFontBlocking(opts: { blockMs: number; swapMs: number; fontReadyMs: number }): {
  invisibleTextMs: number;
  blockPaintMs: number;
  swapPaintMs: number;
} {
  const blockPaintMs = Math.min(opts.fontReadyMs, opts.blockMs);
  const swapPaintMs = Math.min(opts.fontReadyMs, opts.swapMs);
  return { invisibleTextMs: blockPaintMs, blockPaintMs, swapPaintMs };
}
