import { createHmac, timingSafeEqual } from "node:crypto";

export type Status = "created" | "paid" | "refunded";
/** The whole order as it was when the event was written, with a number that only goes up. */
export type Order = { id: string; version: number; status: Status };
export type Delivery = { id: string; timestamp: number; body: string; signature: string };

/** An unset variable must not become a key: an empty one lets anybody sign. The specification asks for 24 bytes. */
function keyOf(secret: string): Buffer {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  if (key.length < 24) throw new Error("the webhook secret is missing or too short");
  return key;
}

/** The Standard Webhooks scheme: HMAC SHA-256 over "id.timestamp.body", with the raw body. */
export function sign(secret: string, id: string, timestamp: number, body: string): string {
  const key = keyOf(secret);
  return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Several signatures and several secrets, so that a secret can be changed without losing events. */
export function verify(secrets: string[], d: Delivery, now: number, tolerance = 300): "ok" | "stale" | "bad signature" {
  // NaN compares false with everything, so test for a real number first.
  if (!Number.isFinite(d.timestamp) || Math.abs(now - d.timestamp) > tolerance) return "stale";
  const given = d.signature.split(" ");
  const matches = secrets.some((secret) => {
    const expected = sign(secret, d.id, d.timestamp, d.body);
    return given.some((signature) => same(signature, expected));
  });
  return matches ? "ok" : "bad signature";
}

export type Shop = { orders: Map<string, Order>; parcels: string[] };

/** What many first versions do: trust the request and apply events as they arrive. */
export function createNaiveReceiver() {
  const shop: Shop = { orders: new Map(), parcels: [] };
  return {
    shop,
    receive(d: Delivery): number {
      const order = JSON.parse(d.body) as Order;
      shop.orders.set(order.id, order);
      if (order.status === "paid") shop.parcels.push(order.id);
      return 200;
    },
    work() {},
  };
}

/** Anything the worker cannot use is refused at the door, before it is marked as seen. */
function parseOrder(body: string): Order | undefined {
  try {
    const order = JSON.parse(body) as Partial<Order> | null;
    if (typeof order?.id !== "string" || !Number.isInteger(order.version)) return undefined;
    return ["created", "paid", "refunded"].includes(order.status as string) ? (order as Order) : undefined;
  } catch {
    return undefined;
  }
}

export function createReceiver(secrets: string[]) {
  if (secrets.length === 0) throw new Error("no webhook secret");
  secrets.forEach(keyOf); // fail at startup, not at the first delivery
  const shop: Shop = { orders: new Map(), parcels: [] };
  const seen = new Set<string>();
  const queue: Order[] = [];
  return {
    shop,
    /** Check, record, answer. Nothing slow happens before the answer. */
    receive(d: Delivery, now: number): number {
      if (verify(secrets, d, now) !== "ok") return 400;
      if (seen.has(d.id)) return 200;
      const order = parseOrder(d.body);
      if (!order) return 400;
      // In a database, these two writes are one transaction.
      seen.add(d.id);
      queue.push(order);
      return 200;
    },
    work() {
      for (let order = queue.shift(); order; order = queue.shift()) {
        const current = shop.orders.get(order.id);
        if (current && current.version >= order.version) continue; // older news
        shop.orders.set(order.id, order);
        if (order.status === "paid" && !shop.parcels.includes(order.id)) shop.parcels.push(order.id);
      }
    },
  };
}

/** Challenge 1: try each job up to the limit, then set it aside, so one bad job does not stop the rest. */
export function drain<T>(jobs: T[], handle: (job: T) => void, limit: number): { done: T[]; dead: T[] } {
  const done: T[] = [];
  const dead: T[] = [];
  for (const job of jobs) {
    let worked = false;
    for (let attempt = 1; attempt <= limit && !worked; attempt++) {
      try {
        handle(job);
        worked = true;
      } catch {
        // Try again. A real queue waits longer before each attempt.
      }
    }
    (worked ? done : dead).push(job);
  }
  return { done, dead };
}

/** Challenge 2: hold a change until those before it have arrived, and drop repeats. */
export function createSequencer<T extends { seq: number }>() {
  const waiting = new Map<number, T>();
  let next = 1;
  return (change: T): T[] => {
    if (change.seq >= next) waiting.set(change.seq, change);
    const ready: T[] = [];
    for (let item = waiting.get(next); item; item = waiting.get(next)) {
      waiting.delete(next);
      ready.push(item);
      next++;
    }
    return ready;
  };
}
