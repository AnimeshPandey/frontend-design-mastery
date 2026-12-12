import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

type Line = { sku: string; size?: string; qty: number; unit: number };
type Checkout = { mandate: string; merchant: string; category: string; currency: string; lines: Line[]; shipping: number; tax: number };
type OpenMandate = {
  id: string;
  currency: string;
  maxTotal: number;
  categories: string[];
  merchants?: string[];
  items?: { sku: string; size?: string }[];
  notAfter: number;
  approveAbove: number;
};

const NOW = 1_800_000_000;
const open: OpenMandate = {
  id: "om_1",
  currency: "usd",
  maxTotal: 12_000,
  categories: ["shoes"],
  merchants: ["runshop", "trailco"],
  items: [{ sku: "trail-runner", size: "10" }, { sku: "socks" }],
  notAfter: NOW + 7 * 86_400,
  approveAbove: 10_000,
};
const co: Checkout = {
  mandate: "om_1",
  merchant: "runshop",
  category: "shoes",
  currency: "usd",
  lines: [{ sku: "trail-runner", size: "10", qty: 1, unit: 8_900 }, { sku: "socks", size: "M", qty: 2, unit: 900 }],
  shipping: 500,
  tax: 800,
};

describe("Challenge 1: check a final checkout against an open mandate", () => {
  it("accepts a checkout inside the mandate and says when the person must approve it", async () => {
    // @ts-expect-error challenge
    const { checkCheckout } = await import("./agent-payments-and-mandates.js");
    expect(checkCheckout(open, co, NOW, new Set())).toEqual({ ok: true, total: 12_000, needsApproval: true });
    expect(checkCheckout(open, { ...co, lines: [co.lines[0]!], tax: 0 }, NOW, new Set())).toEqual({ ok: true, total: 9_400, needsApproval: false });
    expect(checkCheckout({ ...open, merchants: undefined, items: undefined }, { ...co, merchant: "anyshop", lines: [{ sku: "boot", qty: 1, unit: 100 }] }, NOW, new Set()).ok).toBe(true);
    expect(checkCheckout(open, { ...co, currency: "USD" }, NOW, new Set()).ok).toBe(true);
  });

  it("names the first rule a checkout breaks", async () => {
    // @ts-expect-error challenge
    const { checkCheckout } = await import("./agent-payments-and-mandates.js");
    const why = (c: Partial<Checkout>, now = NOW, used = new Set<string>()) => {
      const r = checkCheckout(open, { ...co, ...c }, now, used);
      return r.ok ? "ok" : r.reason;
    };
    expect(why({ mandate: "om_2" })).toBe("wrong mandate");
    expect(why({}, NOW + 7 * 86_400 + 1)).toBe("expired");
    expect(why({}, NOW, new Set(["om_1"]))).toBe("already used");
    expect(why({ currency: "eur" })).toBe("currency");
    expect(why({ merchant: "pricey-shoes" })).toBe("merchant");
    expect(why({ category: "electronics" })).toBe("category");
    expect(why({ lines: [{ sku: "trail-runner", size: "11", qty: 1, unit: 8_900 }] })).toBe("item");
    expect(why({ lines: [{ sku: "gift-card", qty: 1, unit: 100 }] })).toBe("item");
    expect(why({ shipping: 501 })).toBe("over budget");
    expect(why({ merchant: "pricey-shoes", shipping: 99_999 })).toBe("merchant");
  });

  it("rejects amounts that are not whole minor units", async () => {
    // @ts-expect-error challenge
    const { checkCheckout } = await import("./agent-payments-and-mandates.js");
    expect(() => checkCheckout(open, { ...co, tax: 8.5 }, NOW, new Set())).toThrow(RangeError);
    expect(() => checkCheckout(open, { ...co, shipping: -1 }, NOW, new Set())).toThrow(RangeError);
    expect(() => checkCheckout(open, { ...co, lines: [{ sku: "socks", qty: 0, unit: 900 }] }, NOW, new Set())).toThrow(RangeError);
    expect(() => checkCheckout({ ...open, maxTotal: 120.5 }, co, NOW, new Set())).toThrow(RangeError);
  });

  it("property: an accepted checkout is inside every limit of the mandate", async () => {
    // @ts-expect-error challenge
    const { checkCheckout } = await import("./agent-payments-and-mandates.js");
    const rng = mulberry32(114);
    const skus = ["trail-runner", "socks", "boot"];
    for (let i = 0; i < 300; i++) {
      const lines = Array.from({ length: rng.int(1, 3) }, () => ({ sku: skus[rng.int(0, 2)]!, size: rng.next() < 0.5 ? "10" : "11", qty: rng.int(1, 3), unit: rng.int(100, 9_000) }));
      const c = { ...co, merchant: ["runshop", "trailco", "other"][rng.int(0, 2)]!, lines, shipping: rng.int(0, 900), tax: rng.int(0, 900) };
      const r = checkCheckout(open, c, NOW, new Set());
      const total = lines.reduce((s, l) => s + l.qty * l.unit, 0) + c.shipping + c.tax;
      if (!r.ok) continue;
      expect(r.total).toBe(total);
      expect(total).toBeLessThanOrEqual(open.maxTotal);
      expect(open.merchants).toContain(c.merchant);
      expect(lines.every((l) => l.sku !== "boot" && (l.sku !== "trail-runner" || l.size === "10"))).toBe(true);
      expect(r.needsApproval).toBe(total > open.approveAbove);
    }
  });
});

describe("Challenge 2: a processor where a repeated payment is the same payment", () => {
  it("returns the first charge for a repeated key and refuses a key reused for another request", async () => {
    // @ts-expect-error challenge
    const { createProcessor } = await import("./agent-payments-and-mandates.js");
    const p = createProcessor();
    const req = { key: "k1", mandate: "om_1", merchant: "runshop", amount: 12_000 };
    expect(p.pay(req)).toEqual({ id: "ch_1", amount: 12_000, replayed: false });
    expect(p.pay(req)).toEqual({ id: "ch_1", amount: 12_000, replayed: true });
    expect(() => p.pay({ ...req, amount: 12_001 })).toThrow("idempotency key reused with a different request");
    expect(() => p.pay({ ...req, merchant: "trailco" })).toThrow("idempotency key reused with a different request");
    expect(() => p.pay({ ...req, key: "k2" })).toThrow("mandate already used");
    expect(p.pay({ key: "k3", mandate: "om_2", merchant: "runshop", amount: 500 })).toEqual({ id: "ch_2", amount: 500, replayed: false });
    expect(p.charges()).toEqual([
      { id: "ch_1", mandate: "om_1", merchant: "runshop", amount: 12_000 },
      { id: "ch_2", mandate: "om_2", merchant: "runshop", amount: 500 },
    ]);
  });

  it("keeps processors separate", async () => {
    // @ts-expect-error challenge
    const { createProcessor } = await import("./agent-payments-and-mandates.js");
    const a = createProcessor();
    const b = createProcessor();
    a.pay({ key: "k", mandate: "m", merchant: "x", amount: 1 });
    expect(b.pay({ key: "k", mandate: "m", merchant: "x", amount: 1 })).toEqual({ id: "ch_1", amount: 1, replayed: false });
  });

  it("property: retries and restarts charge each mandate once", async () => {
    // @ts-expect-error challenge
    const { createProcessor } = await import("./agent-payments-and-mandates.js");
    const rng = mulberry32(1140);
    const p = createProcessor();
    const amounts = new Map<string, number>();
    for (let run = 0; run < 400; run++) {
      const mandate = `om_${rng.int(1, 150)}`;
      if (!amounts.has(mandate)) amounts.set(mandate, rng.int(100, 30_000));
      const req = { key: `k_${run}`, mandate, merchant: "runshop", amount: amounts.get(mandate)! };
      for (let attempt = 0; attempt <= rng.int(0, 2); attempt++) {
        try {
          p.pay(req);
        } catch (e) {
          expect((e as Error).message).toBe("mandate already used");
        }
      }
    }
    const charges = p.charges() as { mandate: string; amount: number }[];
    expect(charges.length).toBe(amounts.size);
    expect(new Set(charges.map((c) => c.mandate)).size).toBe(amounts.size);
    for (const c of charges) expect(c.amount).toBe(amounts.get(c.mandate));
  });
});
