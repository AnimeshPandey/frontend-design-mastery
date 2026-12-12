import type { Clock } from "../../../lib/clock.js";
export type Resource = {
  name: string;
  fields: Record<string, number>;
  needed: string[];
  dependsOn: string | null;
  instances: number;
};

export const RTT_MS = 100;
export const INTERNAL_MS = 10;
export const RESPONSE_OVERHEAD = 300;

export const ORDER_PAGE: Resource[] = [
  {
    name: "order",
    fields: { id: 8, status: 12, total: 10, customerId: 8, shipmentId: 8, createdAt: 24, notes: 400, flags: 120 },
    needed: ["status", "total", "createdAt"],
    dependsOn: null,
    instances: 1,
  },
  {
    name: "customer",
    fields: { id: 8, name: 20, email: 30, address: 200, loyalty: 60, marketingPrefs: 300 },
    needed: ["name"],
    dependsOn: "order",
    instances: 1,
  },
  {
    name: "lineItems",
    fields: { productId: 8, qty: 4, price: 10, discounts: 80 },
    needed: ["qty", "price"],
    dependsOn: "order",
    instances: 3,
  },
  {
    name: "shipment",
    fields: { id: 8, status: 12, eta: 24, carrier: 20, trackingEvents: 900 },
    needed: ["status", "eta", "carrier"],
    dependsOn: "order",
    instances: 1,
  },
  {
    name: "product",
    fields: { id: 8, title: 40, image: 60, description: 1200, specs: 800 },
    needed: ["title", "image"],
    dependsOn: "lineItems",
    instances: 3,
  },
];

const obj = (fields: Record<string, number>, keys: string[]) =>
  Object.fromEntries(keys.map((k) => [k, "x".repeat(fields[k] ?? 0)]));
const size = (v: unknown) => JSON.stringify(v).length;

export function depthOf(page: Resource[], name: string): number {
  const r = page.find((p) => p.name === name)!;
  return r.dependsOn ? 1 + depthOf(page, r.dependsOn) : 1;
}

export type Plan = { requests: number; roundTrips: number; latencyMs: number; bytes: number };

export function restPlan(page: Resource[]): Plan {
  const requestsFor = (r: Resource) => (r.name === "lineItems" ? 1 : r.instances);
  const bytes = page.reduce((sum, r) => {
    const body = Array.from({ length: r.instances }, () => obj(r.fields, Object.keys(r.fields)));
    return sum + size(body) + RESPONSE_OVERHEAD * requestsFor(r);
  }, 0);
  const roundTrips = Math.max(...page.map((r) => depthOf(page, r.name)));
  return { requests: page.reduce((n, r) => n + requestsFor(r), 0), roundTrips, latencyMs: roundTrips * RTT_MS, bytes };
}

export function graphqlPlan(page: Resource[]): Plan {
  const body = Object.fromEntries(
    page.map((r) => [
      r.name,
      Array.from({ length: r.instances }, () => ({ ...obj(r.fields, ["id", ...r.needed]), __typename: r.name })),
    ]),
  );
  const depth = Math.max(...page.map((r) => depthOf(page, r.name)));
  return { requests: 1, roundTrips: 1, latencyMs: RTT_MS + depth * INTERNAL_MS, bytes: size({ data: body }) + RESPONSE_OVERHEAD };
}

export function bffPlan(page: Resource[], view: Record<string, number>): Plan {
  const depth = Math.max(...page.map((r) => depthOf(page, r.name)));
  return { requests: 1, roundTrips: 1, latencyMs: RTT_MS + depth * INTERNAL_MS, bytes: size(obj(view, Object.keys(view))) + RESPONSE_OVERHEAD };
}

export const ORDER_VIEW = { summary: 40, customer: 20, line1: 120, line2: 120, line3: 120, delivery: 40 };

export function createLoader<K, V>(batch: (keys: K[]) => Promise<V[]>) {
  let queue: { key: K; resolve(v: V): void; reject(e: unknown): void }[] = [];
  return (key: K) =>
    new Promise<V>((resolve, reject) => {
      queue.push({ key, resolve, reject });
      if (queue.length > 1) return;
      queueMicrotask(() => {
        const jobs = queue;
        queue = [];
        batch(jobs.map((j) => j.key)).then(
          (values) => jobs.forEach((j, i) => j.resolve(values[i]!)),
          (e) => jobs.forEach((j) => j.reject(e)),
        );
      });
    });
}

export async function resolveOrders(n: number, batching: boolean): Promise<number> {
  let calls = 0;
  const fetchOrders = async () => {
    calls++;
    return Array.from({ length: n }, (_, i) => ({ id: i, customerId: i % 7 }));
  };
  const fetchCustomer = async (id: number) => {
    calls++;
    return { id };
  };
  const loader = createLoader(async (ids: number[]) => {
    calls++;
    return ids.map((id) => ({ id }));
  });
  const orders = await fetchOrders();
  await Promise.all(orders.map((o) => (batching ? loader(o.customerId) : fetchCustomer(o.customerId))));
  return calls;
}

export function createBatcher<V>(opts: { clock: Clock; windowMs: number; send(keys: string[]): Record<string, V> }) {
  let pending = new Map<string, { resolve(v: V): void }[]>();
  let timer: number | null = null;
  const flush = () => {
    timer = null;
    const batch = pending;
    pending = new Map();
    const values = opts.send([...batch.keys()]);
    for (const [k, waiters] of batch) waiters.forEach((w) => w.resolve(values[k]!));
  };
  return {
    load: (key: string) =>
      new Promise<V>((resolve) => {
        pending.set(key, [...(pending.get(key) ?? []), { resolve }]);
        timer ??= opts.clock.setTimeout(flush, opts.windowMs);
      }),
  };
}

export function resolvePartial(resolvers: Record<string, () => unknown>, opts: { required: string[] }) {
  const data: Record<string, unknown> = {};
  const errors: { path: string[]; message: string }[] = [];
  let fatal = false;
  for (const [field, resolve] of Object.entries(resolvers)) {
    try {
      data[field] = resolve();
    } catch (e) {
      data[field] = null;
      errors.push({ path: [field], message: (e as Error).message });
      if (opts.required.includes(field)) fatal = true;
    }
  }
  return { data: fatal ? null : data, errors };
}
