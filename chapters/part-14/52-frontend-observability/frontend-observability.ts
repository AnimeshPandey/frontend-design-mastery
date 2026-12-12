import type { Rng } from "../../../lib/rng.js";
import type { Clock } from "../../../lib/clock.js";

export type ErrorEvent = { message: string; stack: string[] };

const CAUSES = [
  {
    make: (r: Rng) => `Cannot read properties of undefined (reading 'price') at item ${r.int(1, 99999)}`,
    stack: ["renderPrice", "CartRow", "CartList"],
  },
  {
    make: (r: Rng) => `Request to https://api.example.com/orders/${r.int(1, 99999)} failed with 50${r.int(0, 4)}`,
    stack: ["fetchOrder", "loadOrderPage", "router"],
  },
  {
    make: (r: Rng) => `Invalid date "${2020 + r.int(0, 6)}-${r.int(13, 99)}-01" in field 0x${r.int(4096, 65535).toString(16)}`,
    stack: ["parseDate", "DateField", "CheckoutForm"],
  },
];

export function errorStream(rng: Rng, count: number): ErrorEvent[] {
  return Array.from({ length: count }, () => {
    const cause = CAUSES[rng.int(0, CAUSES.length - 1)]!;
    const frames = cause.stack.map((fn) => `${fn} (app.${rng.int(1, 3)}.js:${rng.int(1, 900)}:${rng.int(1, 80)})`);
    return { message: cause.make(rng), stack: frames };
  });
}

export const normalizeMessage = (m: string) =>
  m
    .replace(/https?:\/\/[^\s"']+/g, "<url>")
    .replace(/0x[0-9a-f]+/gi, "<hex>")
    .replace(/"[^"]*"/g, "<str>")
    .replace(/\d+/g, "<n>");

export const fingerprint = (e: ErrorEvent) =>
  `${normalizeMessage(e.message)} | ${e.stack.map((f) => f.split(" ")[0]).join(">")}`;

export function groupBy(events: ErrorEvent[], key: (e: ErrorEvent) => string) {
  const groups = new Map<string, number>();
  for (const e of events) groups.set(key(e), (groups.get(key(e)) ?? 0) + 1);
  return groups;
}

export type Transport = "fetch" | "keepalive";

/** A page hides; the browser tears it down after `teardownMs`; a plain fetch needs `latencyMs` to finish. */
export function deliverOnPagehide(rng: Rng, sessions: number, transport: Transport) {
  let lost = 0;
  for (let i = 0; i < sessions; i++) {
    const latencyMs = rng.int(20, 300);
    const teardownMs = rng.int(0, 100);
    if (transport === "fetch" && latencyMs > teardownMs) lost++;
  }
  return { sessions, lost };
}

export type PageEvent = { type: string };

export function weightedSample(rng: Rng, events: PageEvent[], rate: number) {
  const estimate = new Map<string, number>();
  const truth = new Map<string, number>();
  let kept = 0;
  for (const e of events) {
    truth.set(e.type, (truth.get(e.type) ?? 0) + 1);
    if (rng.next() >= rate) continue;
    kept++;
    estimate.set(e.type, (estimate.get(e.type) ?? 0) + 1 / rate);
  }
  return { kept, rows: [...truth].map(([type, n]) => ({ type, truth: n, estimate: Math.round(estimate.get(type) ?? 0) })) };
}

export function pageEvents(rng: Rng, count: number): PageEvent[] {
  return Array.from({ length: count }, () => {
    const r = rng.next();
    return { type: r < 0.7 ? "page_view" : r < 0.97 ? "click" : r < 0.998 ? "add_to_cart" : "checkout_error" };
  });
}

export function tailSample<T extends { events: { error?: boolean }[] }>(traces: T[], rate: number, rng: Rng) {
  const kept: { trace: T; weight: number }[] = [];
  for (const trace of traces) {
    if (trace.events.some((e) => e.error)) kept.push({ trace, weight: 1 });
    else if (rng.next() < rate) kept.push({ trace, weight: 1 / rate });
  }
  return kept;
}

export function createBatchSender<T>(o: {
  clock: Clock;
  maxBatch: number;
  flushMs: number;
  baseBackoffMs: number;
  send: (batch: T[]) => boolean;
}) {
  let queue: T[] = [];
  let batch: T[] | null = null;
  let attempt = 0;
  let timer: number | null = null;
  const schedule = (ms: number) => {
    if (timer !== null) o.clock.clearTimeout(timer);
    timer = o.clock.setTimeout(() => {
      timer = null;
      trySend();
    }, ms);
  };
  const trySend = (): void => {
    if (!batch) {
      if (queue.length === 0) return;
      batch = queue.slice(0, o.maxBatch);
      queue = queue.slice(o.maxBatch);
      attempt = 0;
    }
    if (!o.send(batch)) return schedule(o.baseBackoffMs * 2 ** attempt++);
    batch = null;
    if (queue.length >= o.maxBatch) trySend();
    else if (queue.length > 0) schedule(o.flushMs);
  };
  return {
    add(item: T) {
      queue.push(item);
      if (batch) return;
      if (queue.length >= o.maxBatch) trySend();
      else if (timer === null) schedule(o.flushMs);
    },
    pending: () => queue.length + (batch?.length ?? 0),
  };
}
