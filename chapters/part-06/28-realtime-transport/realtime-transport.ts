/**
 * SSE / WebSocket client models — reconnect backoff + jitter, Last-Event-ID replay.
 */
import type { Clock } from "../../../lib/clock.js";
import type { Rng } from "../../../lib/rng.js";
import { realClock } from "../../../lib/clock.js";
import { mulberry32 } from "../../../lib/rng.js";

export type TransportEvent = {
  id: string;
  data: string;
};

export type SseClient = {
  connect(): void;
  disconnect(): void;
  /** Simulate server drop; schedules reconnect. */
  drop(): void;
  /** Deliver an event (with optional id for Last-Event-ID). */
  push(ev: TransportEvent): void;
  /** Replay buffered events after Last-Event-ID. */
  replayFrom(lastEventId: string | null): TransportEvent[];
  lastEventId(): string | null;
  isConnected(): boolean;
  reconnectAttempts(): number;
  activeSockets(): number;
  /** Cumulative connect/open calls (storm signal). */
  totalOpens(): number;
  applied(): ReadonlyArray<TransportEvent>;
};

export type WsClient = SseClient & {
  send(data: string): void;
  sent(): ReadonlyArray<string>;
};

export type ReconnectOptions = {
  baseMs?: number;
  maxMs?: number;
  jitter?: boolean;
  /** Naive mode: reconnect immediately every drop (storm). */
  naive?: boolean;
};

function backoffMs(
  attempt: number,
  opts: Required<Pick<ReconnectOptions, "baseMs" | "maxMs" | "jitter" | "naive">>,
  rng: Rng,
): number {
  if (opts.naive) return 0;
  const exp = Math.min(opts.maxMs, opts.baseMs * 2 ** Math.max(0, attempt - 1));
  if (!opts.jitter) return exp;
  // Full jitter: [0, exp]
  return Math.floor(rng.next() * (exp + 1));
}

function createTransport(
  kind: "sse" | "ws",
  clock: Clock,
  rng: Rng,
  reconnect: ReconnectOptions,
): WsClient {
  const opts = {
    baseMs: reconnect.baseMs ?? 100,
    maxMs: reconnect.maxMs ?? 5_000,
    jitter: reconnect.jitter !== false,
    naive: reconnect.naive === true,
  };

  let connected = false;
  let attempts = 0;
  let sockets = 0;
  let totalOpens = 0;
  let lastId: string | null = null;
  let timer: number | undefined;
  const applied: TransportEvent[] = [];
  const serverLog: TransportEvent[] = [];
  const sent: string[] = [];
  const seen = new Set<string>();

  const clearTimer = () => {
    if (timer !== undefined) {
      clock.clearTimeout(timer);
      timer = undefined;
    }
  };

  const open = () => {
    // At-most-one active socket: close previous conceptually.
    sockets = 1;
    totalOpens++;
    connected = true;
  };

  const scheduleReconnect = () => {
    // Naive storms: allow stacking reconnect timers; backoff coalesces.
    if (!opts.naive && timer !== undefined) return;
    attempts++;
    const delay = backoffMs(attempts, opts, rng);
    const id = clock.setTimeout(() => {
      if (timer === id) timer = undefined;
      open();
    }, delay);
    timer = id;
  };

  const api: WsClient = {
    connect() {
      attempts = 0;
      clearTimer();
      open();
    },
    disconnect() {
      clearTimer();
      connected = false;
      sockets = 0;
    },
    drop() {
      if (!connected && sockets === 0) {
        scheduleReconnect();
        return;
      }
      connected = false;
      sockets = 0;
      scheduleReconnect();
    },
    push(ev) {
      serverLog.push(ev);
      if (!connected) return;
      if (seen.has(ev.id)) return;
      seen.add(ev.id);
      lastId = ev.id;
      applied.push(ev);
    },
    replayFrom(lastEventId) {
      const start = lastEventId
        ? serverLog.findIndex((e) => e.id === lastEventId) + 1
        : 0;
      const gap = serverLog.slice(Math.max(0, start));
      for (const ev of gap) {
        if (seen.has(ev.id)) continue;
        seen.add(ev.id);
        lastId = ev.id;
        applied.push(ev);
      }
      return gap;
    },
    lastEventId: () => lastId,
    isConnected: () => connected,
    reconnectAttempts: () => attempts,
    activeSockets: () => sockets,
    totalOpens: () => totalOpens,
    applied: () => applied,
    send(data) {
      if (kind === "ws" && connected) sent.push(data);
    },
    sent: () => sent,
  };
  return api;
}

export function createSseClient(opts?: {
  clock?: Clock;
  rng?: Rng;
  reconnect?: ReconnectOptions;
}): SseClient {
  return createTransport(
    "sse",
    opts?.clock ?? realClock(),
    opts?.rng ?? mulberry32(42),
    opts?.reconnect ?? {},
  );
}

export function createWsClient(opts?: {
  clock?: Clock;
  rng?: Rng;
  reconnect?: ReconnectOptions;
}): WsClient {
  return createTransport(
    "ws",
    opts?.clock ?? realClock(),
    opts?.rng ?? mulberry32(7),
    opts?.reconnect ?? {},
  );
}

export const RTT_MS = 100;
export const HEADER_BYTES = 700;
export const EVENT_BYTES = 200;
export type Feed = { events: number[]; phase: number };

// Notifications arrive at random, about one every 2 minutes.
export function feeds(rng: Rng, users: number, horizonMs: number): Feed[] {
  return Array.from({ length: users }, () => {
    const events: number[] = [];
    for (let t = -Math.log(1 - rng.next()) * 120_000; t < horizonMs; t += -Math.log(1 - rng.next()) * 120_000) events.push(Math.round(t));
    return { events, phase: rng.next() };
  });
}

export const TRANSPORTS = [
  { how: "poll every 5 s", kind: "poll", everyMs: 5000 },
  { how: "poll every 30 s", kind: "poll", everyMs: 30_000 },
  { how: "long polling, 30 s hold", kind: "long", everyMs: 30_000 },
  { how: "server-sent events, 15 s keep-alive", kind: "sse", everyMs: 15_000 },
  { how: "WebSocket, 30 s ping", kind: "ws", everyMs: 30_000 },
] as const;
export type Transport = (typeof TRANSPORTS)[number];

export function deliver(f: Feed, t: Transport, horizonMs: number) {
  const half = RTT_MS / 2;
  const delays: number[] = [];
  let requests = 1;
  let bytes = 0;
  if (t.kind === "poll") {
    const first = f.phase * t.everyMs;
    requests = Math.ceil((horizonMs - first) / t.everyMs);
    for (const e of f.events) delays.push(first + Math.max(0, Math.ceil((e - half - first) / t.everyMs)) * t.everyMs + RTT_MS - e);
    bytes = requests * HEADER_BYTES + f.events.length * EVENT_BYTES;
  } else if (t.kind === "long") {
    let open = half;
    let i = 0;
    const respond = (at: number) => {
      if (at + half < horizonMs) requests++;
      open = at + RTT_MS;
    };
    while (open - half < horizonMs) {
      const e = f.events[i];
      if (e !== undefined && e <= open) {
        for (; i < f.events.length && f.events[i]! <= open; i++) delays.push(open - f.events[i]! + half);
        respond(open);
      } else if (e !== undefined && e < open + t.everyMs) {
        delays.push(half);
        i++;
        respond(e);
      } else respond(open + t.everyMs);
    }
    bytes = requests * HEADER_BYTES + f.events.length * EVENT_BYTES;
  } else {
    for (const _ of f.events) delays.push(half);
    const frame = t.kind === "sse" ? 20 : 4;
    const keepAlive = t.kind === "sse" ? 20 : 8;
    bytes = HEADER_BYTES + f.events.length * (EVENT_BYTES + frame) + Math.floor(horizonMs / t.everyMs) * keepAlive;
  }
  return { requests, bytes, delays };
}

export function transportRun(fs: Feed[], t: Transport, horizonMs: number) {
  const r = fs.map((f) => deliver(f, t, horizonMs));
  const all = r.flatMap((x) => x.delays);
  return {
    requests: Math.round(r.reduce((a, x) => a + x.requests, 0) / fs.length),
    kb: Math.round(r.reduce((a, x) => a + x.bytes, 0) / fs.length / 102.4) / 10,
    delayMs: Math.round(all.reduce((a, b) => a + b, 0) / all.length),
  };
}

export function createWsClientWithHeartbeat(opts: { clock?: Clock; pingMs: number; timeoutMs: number }) {
  const clock = opts.clock ?? realClock();
  let connected = false;
  let lastPong = 0;
  let pings = 0;
  let timer: number | undefined;
  const beat = () => {
    timer = clock.setTimeout(() => {
      if (!connected) return;
      if (clock.now() - lastPong >= opts.timeoutMs) {
        connected = false;
        return;
      }
      pings++;
      beat();
    }, opts.pingMs);
  };
  return {
    connect() {
      connected = true;
      lastPong = clock.now();
      beat();
    },
    pong() {
      lastPong = clock.now();
    },
    disconnect() {
      connected = false;
      if (timer !== undefined) clock.clearTimeout(timer);
    },
    isConnected: () => connected,
    pingsSent: () => pings,
  };
}

export function createAuthedWs(opts: { token: string }) {
  let token = opts.token;
  let connected = false;
  let opens = 0;
  const sent: string[] = [];
  return {
    connect() {
      connected = true;
      opens++;
    },
    refreshToken(next: string) {
      token = next;
      if (connected) sent.push(JSON.stringify({ type: "auth", token: next }));
    },
    token: () => token,
    isConnected: () => connected,
    opens: () => opens,
    sent: (): readonly string[] => sent,
  };
}
