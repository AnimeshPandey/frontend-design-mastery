import type { Rng } from "../../../lib/rng.js";

export type Widget = { id: string; dataset: string; groupBy: string[]; measures: string[]; filters: Record<string, string>; limit?: number };

const w = (id: string, dataset: string, groupBy: string[], measures: string[], extra: Record<string, string> = {}, limit?: number): Widget => ({ id, dataset, groupBy, measures, filters: { range: "last-30-days", ...extra }, ...(limit ? { limit } : {}) });

export const DASHBOARD: Widget[] = [
  w("revenue-by-day", "orders", ["day"], ["sum:revenue"]),
  w("order-value-by-day", "orders", ["day"], ["avg:order_value"]),
  w("users-by-day", "sessions", ["day"], ["distinct:users"]),
  w("clicks-by-day", "ads", ["day"], ["sum:clicks"]),
  w("revenue", "orders", [], ["sum:revenue"]),
  w("impressions-by-day", "ads", ["day"], ["sum:impressions"]),
  w("revenue-by-region", "orders", ["region"], ["sum:revenue"]),
  w("sessions-by-day", "sessions", ["day"], ["count:sessions"]),
  w("orders-by-region", "orders", ["region"], ["count:orders"]),
  w("sessions-by-channel", "sessions", ["channel"], ["count:sessions"]),
  w("spend-by-channel", "ads", ["channel"], ["sum:spend"]),
  w("duration-by-channel", "sessions", ["channel"], ["avg:duration"]),
  w("spend-by-region", "ads", ["region"], ["sum:spend"]),
  w("orders", "orders", [], ["count:orders"]),
  w("revenue-by-day-channel", "orders", ["day", "channel"], ["sum:revenue"]),
  w("spend-by-day-channel", "ads", ["day", "channel"], ["sum:spend"]),
  w("sessions", "sessions", [], ["count:sessions"]),
  w("clicks-by-day-channel", "ads", ["day", "channel"], ["sum:clicks"]),
  w("top-campaigns", "ads", ["campaign"], ["sum:spend"], {}, 10),
  w("orders-by-channel", "orders", ["channel"], ["count:orders"]),
  w("top-products", "orders", ["product"], ["sum:revenue"], {}, 10),
  w("emea-revenue-by-day", "orders", ["day"], ["sum:revenue"], { region: "EMEA" }),
  w("spend", "ads", [], ["sum:spend"]),
  w("emea-sessions-by-day", "sessions", ["day"], ["count:sessions"], { region: "EMEA" }),
];
export const ABOVE_FOLD = new Set(["revenue", "orders", "sessions", "spend", "revenue-by-day", "sessions-by-day", "spend-by-channel", "orders-by-channel"]);

export type Query = { dataset: string; groupBy: string[]; filters: Record<string, string>; measures: string[]; widgets: string[] };

const shape = (x: Widget) => JSON.stringify([x.dataset, [...x.groupBy].sort(), Object.entries(x.filters).sort()]);

export function mergeExact(widgets: Widget[]): Query[] {
  const out: Query[] = [];
  const at = new Map<string, Query>();
  for (const x of widgets) {
    const q = x.limit ? undefined : at.get(shape(x));
    if (q) {
      q.widgets.push(x.id);
      for (const m of x.measures) if (!q.measures.includes(m)) q.measures.push(m);
      continue;
    }
    const fresh = { dataset: x.dataset, groupBy: x.groupBy, filters: x.filters, measures: [...x.measures], widgets: [x.id] };
    out.push(fresh);
    if (!x.limit) at.set(shape(x), fresh);
  }
  return out;
}

export const RTT = 80;
export const SLOTS = 4;
export const QUERY_MS: Record<string, number> = { orders: 600, sessions: 900, ads: 400 };

export const PLANS = ["one request per widget, in page order", "merged queries, in page order", "merged queries, visible widgets first"] as const;
export type Plan = (typeof PLANS)[number];

export function load(rng: Rng, widgets: Widget[], how: Plan): { requests: number; visibleMs: number; allMs: number; warehouseMs: number } {
  let queries = how === "one request per widget, in page order" ? widgets.map((x) => ({ dataset: x.dataset, groupBy: x.groupBy, filters: x.filters, measures: x.measures, widgets: [x.id] })) : mergeExact(widgets);
  const visible = ABOVE_FOLD;
  if (how === "merged queries, visible widgets first") queries = [...queries.filter((q) => q.widgets.some((id) => visible.has(id))), ...queries.filter((q) => !q.widgets.some((id) => visible.has(id)))];
  const slots = Array.from({ length: SLOTS }, () => 0);
  const done = new Map<string, number>();
  let warehouseMs = 0;
  for (const q of queries) {
    const run = QUERY_MS[q.dataset]! * (0.7 + rng.next() * 0.6) * (1 + 0.1 * (q.measures.length - 1));
    warehouseMs += run;
    const i = slots.indexOf(Math.min(...slots));
    slots[i] = slots[i]! + RTT + run;
    for (const id of q.widgets) done.set(id, slots[i]!);
  }
  const times = widgets.map((x) => done.get(x.id)!);
  return { requests: queries.length, visibleMs: Math.max(...widgets.filter((x) => visible.has(x.id)).map((x) => done.get(x.id)!)), allMs: Math.max(...times), warehouseMs };
}

export const JSON_ROW_BYTES = 105;
export const JSON_GZIP = 8;
export const JSON_PARSE_MB_S = 300;
export const JSON_HEAP_PER_ROW = 160;
export const ARROW_ROW_BYTES = 22;
export const ARROW_ZSTD = 2;
export const ARROW_DECOMPRESS_MB_S = 1_000;

export function decode(rows: number, format: "JSON" | "Arrow"): { wire: number; ms: number; memory: number } {
  if (format === "JSON") return { wire: (rows * JSON_ROW_BYTES) / JSON_GZIP, ms: (rows * JSON_ROW_BYTES) / (JSON_PARSE_MB_S * 1_000), memory: rows * (JSON_ROW_BYTES + JSON_HEAP_PER_ROW) };
  return { wire: (rows * ARROW_ROW_BYTES) / ARROW_ZSTD, ms: 0.3 + (rows * ARROW_ROW_BYTES) / (ARROW_DECOMPRESS_MB_S * 1_000), memory: rows * ARROW_ROW_BYTES };
}

export const BW_KB_MS = 2.5;
export const ENGINE_BYTES = 7_000_000;
export const ENGINE_INIT_MS = 500;
export const EXTRACT_ROWS = 2_000_000;
export const CLICK_GAP_MS = 5_000;
export const localQueryMs = (rows: number) => 5 + (rows / 1_000_000) * 15;

export const FILTERING = ["query the server on every click", "query a local extract with DuckDB-Wasm", "server until the extract arrives, then local"] as const;
export type Filtering = (typeof FILTERING)[number];

export function crossFilters(rng: Rng, queries: Query[], clicks: number, how: Filtering): { upfrontBytes: number; readyMs: number; firstMs: number; avgClickMs: number; totalMs: number; rowsShipped: number } {
  const extractBytes = (EXTRACT_ROWS * ARROW_ROW_BYTES) / ARROW_ZSTD;
  const upfrontBytes = how === "query the server on every click" ? 0 : extractBytes + ENGINE_BYTES;
  const readyMs = how === "query the server on every click" ? 0 : upfrontBytes / (BW_KB_MS * 1_000) + ENGINE_INIT_MS;
  const serverClick = () => {
    const slots = Array.from({ length: SLOTS }, () => 0);
    for (const q of queries) {
      const i = slots.indexOf(Math.min(...slots));
      slots[i] = slots[i]! + RTT + QUERY_MS[q.dataset]! * (0.7 + rng.next() * 0.6);
    }
    return Math.max(...slots);
  };
  const localClick = () => queries.length * localQueryMs(EXTRACT_ROWS);
  const waits: number[] = [];
  for (let c = 0; c < clicks; c++) {
    const at = (c + 1) * CLICK_GAP_MS;
    if (how === "query the server on every click") waits.push(serverClick());
    else if (how === "query a local extract with DuckDB-Wasm") waits.push(Math.max(0, readyMs - at) + localClick());
    else waits.push(at < readyMs ? serverClick() : localClick());
  }
  const total = waits.reduce((a, b) => a + b, 0);
  return { upfrontBytes, readyMs, firstMs: waits[0]!, avgClickMs: total / clicks, totalMs: total, rowsShipped: how === "query the server on every click" ? 0 : EXTRACT_ROWS };
}

type Planned = { dataset: string; groupBy: string[]; filters: Record<string, string>; measures: string[]; widgets: string[]; first: number; limit?: number };

const additive = (m: string) => /^(sum|count):/.test(m);

export function planQueries(widgets: Widget[]): Omit<Planned, "first">[] {
  const planned: Planned[] = [];
  const byDepth = widgets.map((x, i) => ({ x, i })).sort((a, b) => b.x.groupBy.length - a.x.groupBy.length || a.i - b.i);
  for (const { x, i } of byDepth) {
    const key = JSON.stringify([x.dataset, Object.entries(x.filters).sort()]);
    const fits = (q: Planned) =>
      !x.limit && !q.limit && JSON.stringify([q.dataset, Object.entries(q.filters).sort()]) === key &&
      x.groupBy.every((g) => q.groupBy.includes(g)) &&
      (q.groupBy.length === x.groupBy.length || x.measures.every(additive));
    const q = planned.find(fits);
    if (q) {
      q.widgets.push(x.id);
      q.first = Math.min(q.first, i);
      for (const m of x.measures) if (!q.measures.includes(m)) q.measures.push(m);
    } else planned.push({ dataset: x.dataset, groupBy: x.groupBy, filters: x.filters, measures: [...x.measures], widgets: [x.id], first: i, ...(x.limit ? { limit: x.limit } : {}) });
  }
  const at = new Map(widgets.map((x, i) => [x.id, i]));
  return planned
    .sort((a, b) => a.first - b.first)
    .map(({ first: _, ...q }) => ({ ...q, measures: [...q.measures].sort(), widgets: [...q.widgets].sort((a, b) => at.get(a)! - at.get(b)!) }));
}

type Selection = { widget: string; dimension: string; values: readonly string[] };
type CrossEvent = { type: "click"; widget: string; dimension: string; value: string; additive: boolean } | { type: "clear"; widget?: string };

export function crossFilter(widgets: { id: string; dims: string[] }[], state: readonly Selection[], event: CrossEvent): { state: Selection[]; refresh: string[] } {
  let next: Selection[];
  if (event.type === "clear") next = event.widget ? state.filter((s) => s.widget !== event.widget) : [];
  else {
    const old = state.find((s) => s.widget === event.widget && s.dimension === event.dimension);
    const values = event.additive
      ? old?.values.includes(event.value) ? old.values.filter((v) => v !== event.value) : [...(old?.values ?? []), event.value].sort()
      : old?.values.length === 1 && old.values[0] === event.value ? [] : [event.value];
    const sel = { widget: event.widget, dimension: event.dimension, values };
    next = old ? state.flatMap((s) => (s === old ? (values.length ? [sel] : []) : [s])) : values.length ? [...state.filter((s) => s.widget !== event.widget), sel] : [...state];
  }
  const seen = (w: { id: string; dims: string[] }, ss: readonly Selection[]) => JSON.stringify(ss.filter((s) => s.widget !== w.id && w.dims.includes(s.dimension)).map((s) => [s.dimension, s.values]));
  return { state: next, refresh: widgets.filter((w) => seen(w, state) !== seen(w, next)).map((w) => w.id) };
}
