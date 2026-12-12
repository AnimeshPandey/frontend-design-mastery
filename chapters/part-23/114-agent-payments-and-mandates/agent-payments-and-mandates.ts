import type { Rng } from "../../../lib/rng.js";

export const CATEGORIES = ["shoes", "groceries", "travel", "electronics"] as const;

export type Outcome = "right" | "wrong item" | "over budget" | "injected merchant" | "after the window";
export type Task = {
  budget: number;
  itemsNamed: boolean;
  merchantsNamed: boolean;
  outcome: Outcome;
  sameCategory: boolean;
  price: number;
};

// What the agent ends up trying to buy: 82% right, the rest wrong in one of four ways.
export function tasks(rng: Rng, n: number): Task[] {
  return Array.from({ length: n }, () => {
    const budget = rng.int(40, 300);
    const r = rng.next();
    const outcome: Outcome =
      r < 0.82 ? "right" : r < 0.89 ? "wrong item" : r < 0.93 ? "over budget" : r < 0.97 ? "injected merchant" : "after the window";
    const over = outcome === "over budget";
    return {
      budget,
      itemsNamed: rng.next() < 0.7,
      merchantsNamed: rng.next() < 0.6,
      outcome,
      sameCategory: rng.next() < 0.5,
      price: Math.round(budget * (over ? 1.05 + rng.next() * 0.45 : 0.5 + rng.next() * 0.5)),
    };
  });
}

export const AUTH = [
  { how: "a stored card the agent can charge", open: false, askAll: false, askDiffers: false, askAbove: Infinity },
  { how: "an open mandate: budget, category or merchants, expiry, one use", open: true, askAll: false, askDiffers: false, askAbove: Infinity },
  { how: "the person approves every closed mandate", open: false, askAll: true, askDiffers: false, askAbove: Infinity },
  { how: "open mandate; the person approves the checkout if items differ or it costs over $150", open: true, askAll: false, askDiffers: true, askAbove: 150 },
] as const;
export type Auth = (typeof AUTH)[number];

export const NOTICE = { everyCheckout: 0.85, rarePrompt: 0.97 };
export const PROMPT_SECONDS = 10;

export function blockedByOpen(t: Task) {
  if (t.outcome === "over budget" || t.outcome === "after the window") return true;
  return t.outcome === "injected merchant" && (!t.sameCategory || t.merchantsNamed);
}

export function authorize(rng: Rng, ts: Task[], a: Auth) {
  let wrong = 0;
  let prompts = 0;
  for (const t of ts) {
    if (a.open && blockedByOpen(t)) continue;
    const differs = a.askDiffers && t.outcome === "wrong item" && t.itemsNamed;
    const ask = a.askAll || differs || t.price > a.askAbove;
    if (ask) prompts++;
    if (t.outcome === "right") continue;
    const caught = ask && rng.next() < (a.askAll ? NOTICE.everyCheckout : NOTICE.rarePrompt);
    if (!caught) wrong++;
  }
  return { wrongPer10k: (wrong / ts.length) * 10_000, prompts: prompts / ts.length, seconds: (prompts / ts.length) * PROMPT_SECONDS };
}

export const CHECKOUT = [
  { how: "the agent drives the merchant's web checkout with the saved card", fail: 0.09, feesHidden: 0.35, injection: 0.02, scoped: false },
  { how: "a checkout API (ACP or UCP), the agent holds the card number", fail: 0.01, feesHidden: 0, injection: 0.003, scoped: false },
  { how: "a checkout API and a one-time token for that session, merchant and amount", fail: 0.01, feesHidden: 0, injection: 0.003, scoped: true },
] as const;
export type Checkout = (typeof CHECKOUT)[number];

export const CARD_LIMIT = 5_000;

// A leaked card works anywhere up to its limit; a scoped token only for that checkout's total at that merchant.
export function checkout(rng: Rng, n: number, c: Checkout) {
  let done = 0;
  let surprise = 0;
  let injected = 0;
  let leaked = 0;
  let exposure = 0;
  for (let i = 0; i < n; i++) {
    const fails = rng.next() < c.fail;
    const hidden = rng.next() < c.feesHidden;
    const meets = rng.next() < c.injection;
    const leaks = rng.next() < 0.01;
    const total = rng.int(20, 300);
    if (meets) injected++;
    if (leaks) {
      leaked++;
      exposure += c.scoped ? total : CARD_LIMIT;
    }
    if (fails) continue;
    done++;
    if (hidden) surprise++;
  }
  return { completed: done / n, surprise, injected, exposure: leaked ? exposure / leaked : 0, scoped: c.scoped };
}

export const RETRY = [
  { how: "no idempotency key", key: "none" },
  { how: "a new key for every attempt", key: "attempt" },
  { how: "one key per checkout session", key: "session" },
  { how: "the single-use mandate, checked by the processor", key: "mandate" },
] as const;
export type Retry = (typeof RETRY)[number];

export type Payment = { timeouts: { landed: boolean }[]; restarted: boolean };

// 5% of calls time out (up to 3 attempts), and the first attempt had landed 60% of the time; 2% of runs restart after paying.
export function payments(rng: Rng, n: number): Payment[] {
  return Array.from({ length: n }, () => {
    const timeouts: { landed: boolean }[] = [];
    while (timeouts.length < 2 && rng.next() < 0.05) timeouts.push({ landed: rng.next() < 0.6 });
    return { timeouts, restarted: rng.next() < 0.02 };
  });
}

export function retries(ps: Payment[], r: Retry) {
  let charges = 0;
  for (const p of ps) {
    const landed = p.timeouts.filter((t) => t.landed).length;
    const attempts = r.key === "none" || r.key === "attempt" ? 1 + landed : 1;
    charges += attempts + (p.restarted && r.key !== "mandate" ? attempts : 0);
  }
  return { duplicates: charges - ps.length };
}

export type MandateLine = { sku: string; size?: string; qty: number; unit: number };
export type FinalCheckout = { mandate: string; merchant: string; category: string; currency: string; lines: MandateLine[]; shipping: number; tax: number };
export type OpenMandate = {
  id: string;
  currency: string;
  maxTotal: number;
  categories: string[];
  merchants?: string[];
  items?: { sku: string; size?: string }[];
  notAfter: number;
  approveAbove: number;
};
export type CheckReason = "wrong mandate" | "expired" | "already used" | "currency" | "merchant" | "category" | "item" | "over budget";

const minor = (n: number) => {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`not a whole number of minor units: ${n}`);
  return n;
};

export function checkCheckout(
  open: OpenMandate,
  co: FinalCheckout,
  now: number,
  used: Set<string>,
): { ok: true; total: number; needsApproval: boolean } | { ok: false; reason: CheckReason } {
  minor(open.maxTotal);
  minor(open.approveAbove);
  let total = minor(co.shipping) + minor(co.tax);
  for (const l of co.lines) {
    if (!Number.isInteger(l.qty) || l.qty < 1) throw new RangeError(`bad quantity: ${l.qty}`);
    total += l.qty * minor(l.unit);
  }
  const fail = (reason: CheckReason) => ({ ok: false as const, reason });
  if (co.mandate !== open.id) return fail("wrong mandate");
  if (now > open.notAfter) return fail("expired");
  if (used.has(open.id)) return fail("already used");
  if (co.currency.toLowerCase() !== open.currency.toLowerCase()) return fail("currency");
  if (open.merchants && !open.merchants.includes(co.merchant)) return fail("merchant");
  if (!open.categories.includes(co.category)) return fail("category");
  const items = open.items;
  if (items && !co.lines.every((l) => items.some((i) => i.sku === l.sku && (i.size === undefined || i.size === l.size)))) return fail("item");
  if (total > open.maxTotal) return fail("over budget");
  return { ok: true, total, needsApproval: total > open.approveAbove };
}

export type PayRequest = { key: string; mandate: string; merchant: string; amount: number };
export type Charge = { id: string; mandate: string; merchant: string; amount: number };

export function createProcessor() {
  const byKey = new Map<string, { req: PayRequest; charge: Charge }>();
  const byMandate = new Map<string, Charge>();
  const list: Charge[] = [];
  return {
    pay(req: PayRequest) {
      const seen = byKey.get(req.key);
      if (seen) {
        if (seen.req.mandate !== req.mandate || seen.req.merchant !== req.merchant || seen.req.amount !== req.amount) {
          throw new Error("idempotency key reused with a different request");
        }
        return { id: seen.charge.id, amount: seen.charge.amount, replayed: true };
      }
      if (byMandate.has(req.mandate)) throw new Error("mandate already used");
      const charge = { id: `ch_${list.length + 1}`, mandate: req.mandate, merchant: req.merchant, amount: req.amount };
      list.push(charge);
      byKey.set(req.key, { req: { ...req }, charge });
      byMandate.set(req.mandate, charge);
      return { id: charge.id, amount: charge.amount, replayed: false };
    },
    charges: () => list.map((c) => ({ ...c })),
  };
}
