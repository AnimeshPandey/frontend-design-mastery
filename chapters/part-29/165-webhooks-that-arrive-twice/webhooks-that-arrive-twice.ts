import { createHmac, timingSafeEqual } from "node:crypto";

export type Status = "created" | "paid" | "refunded";
/** The whole order as it was when the event was written, with a number that only goes up. */
export type Order = { id: string; version: number; status: Status };
export type Delivery = { id: string; timestamp: number; body: string; signature: string };

/** The Standard Webhooks scheme: HMAC SHA-256 over "id.timestamp.body", with the raw body. */
export function sign(secret: string, id: string, timestamp: number, body: string): string {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Several signatures and several secrets, so that a secret can be changed without losing events. */
export function verify(secrets: string[], d: Delivery, now: number, tolerance = 300): "ok" | "stale" | "bad signature" {
  if (Math.abs(now - d.timestamp) > tolerance) return "stale";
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

export function createReceiver(secrets: string[]) {
  const shop: Shop = { orders: new Map(), parcels: [] };
  const seen = new Set<string>();
  const queue: Order[] = [];
  return {
    shop,
    /** Check, record, answer. Nothing slow happens before the answer. */
    receive(d: Delivery, now: number): number {
      if (verify(secrets, d, now) !== "ok") return 400;
      if (seen.has(d.id)) return 200;
      // In a database, these two writes are one transaction.
      seen.add(d.id);
      queue.push(JSON.parse(d.body) as Order);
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
