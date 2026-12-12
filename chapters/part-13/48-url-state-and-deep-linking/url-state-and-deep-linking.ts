import type { Rng } from "../../../lib/rng.js";

export const CATEGORIES = ["all", "audio", "laptops", "phones"] as const;
export const SORTS = ["relevance", "price-asc", "price-desc", "rating"] as const;
export const BRANDS = ["acme", "globex", "initech", "umbrella"] as const;

export type Filters = {
  q: string;
  category: (typeof CATEGORIES)[number];
  brands: string[];
  minPrice: number;
  maxPrice: number;
  minRating: number;
  inStock: boolean;
  sort: (typeof SORTS)[number];
};

export const DEFAULTS: Filters = {
  q: "",
  category: "all",
  brands: [],
  minPrice: 0,
  maxPrice: 5000,
  minRating: 0,
  inStock: false,
  sort: "relevance",
};

export function toSearch(f: Filters): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.category !== DEFAULTS.category) p.set("category", f.category);
  for (const b of [...f.brands].sort()) p.append("brand", b);
  if (f.minPrice !== DEFAULTS.minPrice) p.set("min", String(f.minPrice));
  if (f.maxPrice !== DEFAULTS.maxPrice) p.set("max", String(f.maxPrice));
  if (f.minRating !== DEFAULTS.minRating) p.set("rating", String(f.minRating));
  if (f.inStock) p.set("stock", "1");
  if (f.sort !== DEFAULTS.sort) p.set("sort", f.sort);
  return p.toString();
}

const oneOf = <T extends string>(allowed: readonly T[], v: string | null, fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;
const num = (v: string | null, min: number, max: number, fallback: number) => {
  const n = v === null ? NaN : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

/** URLs are user input: unknown values fall back to defaults instead of throwing. */
export function fromSearch(search: string): Filters {
  const p = new URLSearchParams(search);
  const minPrice = num(p.get("min"), 0, 5000, DEFAULTS.minPrice);
  return {
    q: (p.get("q") ?? "").slice(0, 100),
    category: oneOf(CATEGORIES, p.get("category"), DEFAULTS.category),
    brands: [...new Set(p.getAll("brand").filter((b) => (BRANDS as readonly string[]).includes(b)))].sort(),
    minPrice,
    maxPrice: num(p.get("max"), minPrice, 5000, DEFAULTS.maxPrice),
    minRating: num(p.get("rating"), 0, 5, DEFAULTS.minRating),
    inStock: p.get("stock") === "1",
    sort: oneOf(SORTS, p.get("sort"), DEFAULTS.sort),
  };
}

export function randomFilters(rng: Rng): Filters {
  const minPrice = rng.int(0, 10) * 100;
  return {
    q: rng.next() < 0.5 ? "" : ["mouse", "usb c hub", "noise cancelling"][rng.int(0, 2)]!,
    category: CATEGORIES[rng.int(0, 3)]!,
    brands: BRANDS.filter(() => rng.next() < 0.3).sort(),
    minPrice,
    maxPrice: Math.max(minPrice, rng.int(5, 50) * 100),
    minRating: rng.int(0, 5),
    inStock: rng.next() < 0.5,
    sort: SORTS[rng.int(0, 3)]!,
  };
}

export const sameFilters = (a: Filters, b: Filters) => JSON.stringify(a) === JSON.stringify(b);

export function shareLinks(rng: Rng, n: number, store: "memory" | "url") {
  let reproduced = 0;
  let nonDefault = 0;
  for (let i = 0; i < n; i++) {
    const f = randomFilters(rng);
    if (!sameFilters(f, DEFAULTS)) nonDefault++;
    const link = store === "url" ? `/search?${toSearch(f)}` : "/search";
    const opened = fromSearch(link.split("?")[1] ?? "");
    if (sameFilters(opened, f)) reproduced++;
  }
  return { links: n, reproduced, nonDefault };
}

export function createHistory(initial: string) {
  const entries = [initial];
  let index = 0;
  return {
    push(url: string) {
      entries.splice(index + 1);
      entries.push(url);
      index++;
    },
    replace(url: string) {
      entries[index] = url;
    },
    back() {
      if (index > 0) index--;
      return entries[index]!;
    },
    current: () => entries[index]!,
    length: () => entries.length,
  };
}

export function typeQuery(text: string, policy: "push" | "replace-then-push") {
  const h = createHistory("/search");
  const startLength = h.length();
  if (policy === "replace-then-push") h.push("/search?q=");
  for (let i = 1; i <= text.length; i++) {
    const url = `/search?${new URLSearchParams({ q: text.slice(0, i) })}`;
    if (policy === "push") h.push(url);
    else h.replace(url);
  }
  let backs = 0;
  while (h.current() !== "/search") {
    h.back();
    backs++;
  }
  return { keystrokes: text.length, entries: h.length() - startLength, backsToLeave: backs };
}

export function canonicalize(search: string, defaults: Record<string, string>): string {
  const pairs = new Map<string, [string, string]>();
  for (const [k, v] of new URLSearchParams(search)) {
    if (v === "" || defaults[k] === v) continue;
    pairs.set(`${k}\u0000${v}`, [k, v]);
  }
  const sorted = [...pairs.values()].sort(([ak, av], [bk, bv]) => (ak === bk ? (av < bv ? -1 : 1) : ak < bk ? -1 : 1));
  return new URLSearchParams(sorted).toString();
}

export function createRestoringRouter(initial: string) {
  const entries: { url: string; transient: Record<string, unknown> }[] = [{ url: initial, transient: {} }];
  let index = 0;
  const at = () => ({ url: entries[index]!.url, transient: { ...entries[index]!.transient } });
  return {
    navigate(url: string) {
      entries.splice(index + 1);
      entries.push({ url, transient: {} });
      index++;
    },
    setTransient(state: Record<string, unknown>) {
      entries[index]!.transient = { ...state };
    },
    back() {
      if (index > 0) index--;
      return at();
    },
    forward() {
      if (index < entries.length - 1) index++;
      return at();
    },
  };
}
