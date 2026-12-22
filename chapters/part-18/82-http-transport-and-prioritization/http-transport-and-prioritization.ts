import type { Rng } from "../../../lib/rng.js";

export type Resource = { name: string; kb: number; urgency: number; incremental: boolean; after: string | null };

export function page(fetchPriority: boolean): Resource[] {
  const r = (name: string, kb: number, urgency: number, incremental: boolean, after: string | null = "html"): Resource => ({ name, kb, urgency, incremental, after });
  return [
    r("html", 30, 0, false, null),
    r("css", 60, 0, false),
    r("hero image", 180, fetchPriority ? 1 : 5, true),
    ...Array.from({ length: 6 }, (_, i) => r(`script ${i + 1}`, 80, 3, false)),
    ...Array.from({ length: 20 }, (_, i) => r(`product image ${i + 1}`, 60, fetchPriority ? 6 : 5, true)),
    r("font regular", 40, 1, false, "css"),
    r("font bold", 40, 1, false, "css"),
  ];
}

export type Transport = { protocol: "HTTP/1.1" | "HTTP/2" | "HTTP/3"; prioritize: boolean };
export type Network = { kbPerMs: number; rttMs: number; loss: number };

type Stream = Resource & { remaining: number; discovered: number; firstByte: number; done: number; conn: number; stalledUntil: number };

export function share<S extends Pick<Resource, "urgency" | "incremental">>(active: S[], budget: number, prioritize: boolean): Map<S, number> {
  const out = new Map<S, number>();
  if (!active.length) return out;
  let group = active;
  if (prioritize) {
    const top = Math.min(...active.map((s) => s.urgency));
    group = active.filter((s) => s.urgency === top);
    const sequential = group.find((s) => !s.incremental);
    if (sequential) group = [sequential];
  }
  for (const s of group) out.set(s, budget / group.length);
  return out;
}

export function load(rng: Rng, resources: Resource[], t: Transport, net: Network) {
  const streams: Stream[] = resources.map((r) => ({ ...r, remaining: r.kb, discovered: r.after ? Infinity : 0, firstByte: Infinity, done: Infinity, conn: -1, stalledUntil: 0 }));
  const setup = t.protocol === "HTTP/3" ? net.rttMs : 2 * net.rttMs;
  const conns = t.protocol === "HTTP/1.1" ? 6 : 1;
  const connReady = Array.from({ length: conns }, (_, i) => (i === 0 ? setup : Infinity));
  const connBusy: (Stream | null)[] = Array.from({ length: conns }, () => null);
  const connStalled = Array.from({ length: conns }, () => 0);
  const stalledBy: (Stream | null)[] = Array.from({ length: conns }, () => null);
  let heldBack = 0;
  for (let now = 0; now < 60_000 && streams.some((s) => s.done === Infinity || s.done > now); now++) {
    for (const s of streams)
      if (s.discovered === Infinity && streams.find((p) => p.name === s.after)!.done <= now) s.discovered = now;
    if (t.protocol === "HTTP/1.1") {
      for (let c = 0; c < conns; c++) if (connBusy[c] && connBusy[c]!.done <= now) connBusy[c] = null;
      const waiting = streams.filter((s) => s.discovered <= now && s.conn < 0);
      for (let c = 0; c < conns && waiting.length; c++) {
        if (connReady[c] === Infinity) connReady[c] = now + setup;
        if (connReady[c]! <= now && !connBusy[c]) {
          const s = waiting.shift()!;
          s.conn = c;
          s.firstByte = now + net.rttMs;
          connBusy[c] = s;
        }
      }
    } else {
      for (const s of streams)
        if (s.conn < 0 && s.discovered <= now && connReady[0]! <= now) {
          s.conn = 0;
          s.firstByte = now + net.rttMs;
        }
    }
    const active = streams.filter((s) => s.firstByte <= now && s.remaining > 0);
    for (const [s, kb] of share(active, net.kbPerMs, t.protocol !== "HTTP/1.1" && t.prioritize)) {
      if (net.loss > 0 && rng.next() < net.loss * (kb / 1.25)) {
        if (t.protocol === "HTTP/3") s.stalledUntil = Math.max(s.stalledUntil, now + net.rttMs);
        else {
          connStalled[s.conn] = Math.max(connStalled[s.conn]!, now + net.rttMs);
          stalledBy[s.conn] = s;
        }
        continue;
      }
      s.remaining -= kb;
      if (s.remaining <= 1e-9) {
        s.remaining = 0;
        s.done = Math.max(now + 1, t.protocol === "HTTP/3" ? s.stalledUntil : connStalled[s.conn]!);
        if (t.protocol !== "HTTP/3" && connStalled[s.conn]! > now + 1 && stalledBy[s.conn] !== s) heldBack++;
      }
    }
  }
  const at = (name: string) => streams.find((s) => s.name === name)!.done;
  return { firstRender: Math.max(at("css"), at("font regular"), at("font bold")), lcp: Math.max(at("css"), at("hero image")), complete: Math.max(...streams.map((s) => s.done)), heldBack };
}

export function parsePriority(header: string) {
  let urgency = 3;
  let incremental = false;
  for (const member of header.split(",")) {
    const [kv = ""] = member.trim().split(";");
    const [key, value] = kv.split("=");
    if (key === "u" && value !== undefined && /^[0-7]$/.test(value)) urgency = Number(value);
    if (key === "i" && (value === undefined || value === "?1" || value === "?0")) incremental = value !== "?0";
  }
  return { urgency, incremental };
}

export function allocate(streams: { id: string; urgency: number; incremental: boolean; remaining: number }[], budget: number) {
  const out: Record<string, number> = Object.fromEntries(streams.map((s) => [s.id, 0]));
  let left = budget;
  for (const u of [...new Set(streams.map((s) => s.urgency))].sort((a, b) => a - b)) {
    const group = streams.filter((s) => s.urgency === u);
    for (const s of group.filter((g) => !g.incremental)) {
      const take = Math.min(s.remaining, left);
      out[s.id] = take;
      left -= take;
    }
    let open = group.filter((g) => g.incremental).sort((a, b) => a.remaining - b.remaining);
    while (open.length && left > 0) {
      const fair = left / open.length;
      const s = open[0]!;
      const take = Math.min(s.remaining, fair);
      if (take < fair) {
        out[s.id] = take;
        left -= take;
        open = open.slice(1);
      } else {
        for (const o of open) out[o.id] = fair;
        left = 0;
        open = [];
      }
    }
  }
  return out;
}


export const SETUP_ROUND_TRIPS = 2;

export const ORIGINS = [
  { how: "everything on one origin", moved: [], preconnect: false },
  { how: "images on a second origin", moved: ["image"], preconnect: false },
  { how: "fonts on a font host", moved: ["font"], preconnect: false },
  { how: "fonts on a font host, preconnect in the HTML", moved: ["font"], preconnect: true },
  { how: "images and fonts on two other origins", moved: ["image", "font"], preconnect: false },
] as const;
export type Origins = (typeof ORIGINS)[number];

// Each origin is its own connection; busy connections split the link equally.
export function loadOrigins(resources: Resource[], o: Origins, net: Network) {
  const moved: readonly string[] = o.moved;
  const origin = (r: Resource) => 1 + moved.findIndex((m) => r.name.includes(m));
  const streams = resources.map((r) => ({ ...r, origin: origin(r), remaining: r.kb, discovered: r.after ? Infinity : 0, firstByte: Infinity, done: Infinity }));
  const setup = SETUP_ROUND_TRIPS * net.rttMs;
  const ready = [setup, ...moved.map(() => Infinity)];
  const html = streams.find((s) => !s.after)!;
  for (let now = 0; now < 60_000 && streams.some((s) => s.done > now); now++) {
    for (const s of streams) if (s.discovered === Infinity && streams.find((p) => p.name === s.after)!.done <= now) s.discovered = now;
    for (let c = 1; c < ready.length; c++)
      if (ready[c] === Infinity && (o.preconnect ? html.done <= now : streams.some((s) => s.origin === c && s.discovered <= now))) ready[c] = now + setup;
    for (const s of streams) if (s.firstByte === Infinity && s.discovered <= now && ready[s.origin]! <= now) s.firstByte = now + net.rttMs;
    const busy = ready.map((_, c) => streams.filter((s) => s.origin === c && s.firstByte <= now && s.remaining > 0)).filter((g) => g.length);
    for (const group of busy)
      for (const [s, kb] of share(group, net.kbPerMs / busy.length, true)) {
        s.remaining -= kb;
        if (s.remaining <= 1e-9) {
          s.remaining = 0;
          s.done = now + 1;
        }
      }
  }
  const at = (name: string) => streams.find((s) => s.name === name)!.done;
  return { connections: ready.length, firstRender: Math.max(at("css"), at("font regular"), at("font bold")), lcp: Math.max(at("css"), at("hero image")), complete: Math.max(...streams.map((s) => s.done)) };
}
