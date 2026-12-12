import type { Rng } from "../../../lib/rng.js";

export const LATENCY = { miss: 450, prefetched: 120, prerendered: 15, bfcache: 10 };
export const KB = { prefetch: 120, prerender: 400 };

export type Site = { links: number[][]; weight: number[] };

export function makeSite(rng: Rng, routes: number, linksPerPage: number): Site {
  const weight = Array.from({ length: routes }, (_, i) => 1 / (i + 1));
  const links = Array.from({ length: routes }, (_, r) => {
    const set = new Set<number>();
    while (set.size < linksPerPage) {
      const to = rng.int(0, routes - 1);
      if (to !== r) set.add(to);
    }
    return [...set];
  });
  return { links, weight };
}

export function pick(rng: Rng, options: number[], weight: number[]): number {
  const total = options.reduce((a, o) => a + weight[o]!, 0);
  let x = rng.next() * total;
  for (const o of options) if ((x -= weight[o]!) < 0) return o;
  return options[options.length - 1]!;
}

export type Policy =
  | "no prefetch"
  | "prefetch every link in the viewport"
  | "prefetch on hover (65 ms)"
  | "prefetch the 2 most likely next pages"
  | "prerender the most likely next page";

export function browse(rng: Rng, site: Site, policy: Policy, navigations: number) {
  const ranked = site.links.map((ls) => [...ls].sort((a, b) => site.weight[b]! - site.weight[a]!));
  let at = 0;
  let hits = 0;
  let wastedKB = 0;
  let latency = 0;
  for (let n = 0; n < navigations; n++) {
    const viaLink = rng.next() < 0.9;
    const to = viaLink ? pick(rng, site.links[at]!, site.weight) : rng.int(0, site.links.length - 1);
    const hovered = rng.next() < 0.85;
    const headStart = rng.int(80, 400);
    const strayHovers = rng.int(0, 2);
    let ms = LATENCY.miss;
    if (policy === "prefetch every link in the viewport") {
      if (site.links[at]!.includes(to)) ms = LATENCY.prefetched;
      wastedKB += KB.prefetch * site.links[at]!.filter((l) => l !== to).length;
    } else if (policy === "prefetch on hover (65 ms)") {
      if (viaLink && hovered) ms = Math.max(LATENCY.prefetched, LATENCY.miss - headStart);
      wastedKB += KB.prefetch * strayHovers;
    } else if (policy === "prefetch the 2 most likely next pages") {
      const top = ranked[at]!.slice(0, 2);
      if (top.includes(to)) ms = LATENCY.prefetched;
      wastedKB += KB.prefetch * top.filter((l) => l !== to).length;
    } else if (policy === "prerender the most likely next page") {
      const top = ranked[at]![0]!;
      if (top === to) ms = LATENCY.prerendered;
      else wastedKB += KB.prerender;
    }
    if (ms < LATENCY.miss) hits++;
    latency += ms;
    at = to;
  }
  return { hitRate: hits / navigations, wastedKB: wastedKB / navigations, meanMs: latency / navigations };
}

export type PageTraits = { unloadListener: boolean; noStore: boolean; openWebSocket: boolean };

export const bfcacheEligible = (p: PageTraits) => !p.unloadListener && !p.noStore && !p.openWebSocket;

export function backNavigations(rng: Rng, page: PageTraits, count: number) {
  let restored = 0;
  let latency = 0;
  for (let i = 0; i < count; i++) {
    const ok = bfcacheEligible(page);
    if (ok) restored++;
    latency += ok ? LATENCY.bfcache : LATENCY.miss * (0.8 + 0.4 * rng.next());
  }
  return { restoredRate: restored / count, meanMs: latency / count };
}

export function createIntentPrefetcher(opts: { dwellMs: number; budget: number; saveData: boolean }) {
  const hovering = new Map<string, number>();
  const pressed: string[] = [];
  const done: string[] = [];
  const take = (href: string, out: string[]) => {
    if (done.includes(href) || done.length >= opts.budget) return;
    done.push(href);
    out.push(href);
  };
  return {
    pointerenter: (href: string, t: number) => void hovering.set(href, t),
    pointerleave: (href: string) => void hovering.delete(href),
    pointerdown: (href: string) => void pressed.push(href),
    tick(t: number) {
      const out: string[] = [];
      for (const href of pressed.splice(0)) take(href, out);
      if (!opts.saveData) for (const [href, since] of hovering) if (t - since >= opts.dwellMs) take(href, out);
      return out;
    },
    prefetched: () => [...done],
  };
}

export function bfcacheBlockers(page: { listeners: string[]; headers: Record<string, string>; open: string[] }) {
  const reasons: string[] = [];
  if (page.listeners.includes("unload")) reasons.push("unload listener");
  const cc = Object.entries(page.headers).find(([k]) => k.toLowerCase() === "cache-control")?.[1] ?? "";
  if (cc.split(",").some((d) => d.trim().toLowerCase() === "no-store")) reasons.push("Cache-Control: no-store");
  const names: Record<string, string> = { websocket: "open WebSocket", webrtc: "open WebRTC connection", "indexeddb-transaction": "IndexedDB transaction in progress" };
  for (const o of page.open) if (names[o]) reasons.push(names[o]!);
  return reasons;
}
