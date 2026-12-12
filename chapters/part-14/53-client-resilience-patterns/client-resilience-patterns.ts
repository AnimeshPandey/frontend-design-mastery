import type { Rng } from "../../../lib/rng.js";
import type { Clock } from "../../../lib/clock.js";

export type Policy = {
  name: string;
  maxRetries: number;
  budgetRatio: number | null;
  breaker: { failures: number; windowMs: number; openMs: number } | null;
};

export type Scenario = { durationMs: number; perSecond: number; incident: [number, number]; incidentFailRate: number; baseFailRate: number };

export function simulate(rng: Rng, policy: Policy, s: Scenario) {
  const gap = 1_000 / s.perSecond;
  let tokens = 10;
  let openUntil = -1;
  let recentFailures: number[] = [];
  const outside = { requests: 0, attempts: 0, ok: 0 };
  const during = { requests: 0, attempts: 0, ok: 0 };

  for (let t = 0; t < s.durationMs; t += gap) {
    const inIncident = t >= s.incident[0] && t < s.incident[1];
    const failRate = inIncident ? s.incidentFailRate : s.baseFailRate;
    const bucket = inIncident ? during : outside;
    if (policy.budgetRatio !== null) tokens = Math.min(10, tokens + policy.budgetRatio);
    bucket.requests++;
    if (t < openUntil) continue;

    for (let attempt = 0; attempt <= policy.maxRetries; attempt++) {
      if (attempt > 0 && policy.budgetRatio !== null) {
        if (tokens < 1) break;
        tokens--;
      }
      bucket.attempts++;
      if (rng.next() >= failRate) {
        bucket.ok++;
        break;
      }
      if (policy.breaker) {
        const b = policy.breaker;
        recentFailures = recentFailures.filter((f) => f > t - b.windowMs);
        recentFailures.push(t);
        if (recentFailures.length >= b.failures) {
          openUntil = t + b.openMs;
          recentFailures = [];
          break;
        }
      }
    }
  }
  const sum = (k: "requests" | "attempts" | "ok") => outside[k] + during[k];
  return {
    amplification: during.attempts / during.requests,
    incidentSuccess: during.ok / during.requests,
    overallSuccess: sum("ok") / sum("requests"),
  };
}

export const POLICIES: Policy[] = [
  { name: "no retries", maxRetries: 0, budgetRatio: null, breaker: null },
  { name: "3 retries each", maxRetries: 3, budgetRatio: null, breaker: null },
  { name: "3 retries, 10% retry budget", maxRetries: 3, budgetRatio: 0.1, breaker: null },
  { name: "budget + circuit breaker", maxRetries: 3, budgetRatio: 0.1, breaker: { failures: 20, windowMs: 2_000, openMs: 5_000 } },
];

/** One widget throwing: a page-level boundary replaces the whole page, region boundaries only that widget. */
export function renderPages(rng: Rng, pages: number, widgets: number, failRate: number) {
  let blankPages = 0;
  let widgetsLostPage = 0;
  let widgetsLostRegion = 0;
  for (let p = 0; p < pages; p++) {
    let failed = 0;
    for (let w = 0; w < widgets; w++) if (rng.next() < failRate) failed++;
    widgetsLostRegion += failed;
    if (failed > 0) {
      blankPages++;
      widgetsLostPage += widgets;
    }
  }
  const slots = pages * widgets;
  return { blankPages, pageLevelLost: widgetsLostPage / slots, regionLost: widgetsLostRegion / slots };
}

export function createCircuitBreaker(o: { clock: Clock; failureThreshold: number; openMs: number }) {
  let failures = 0;
  let openedAt: number | null = null;
  let probing = false;
  const state = () =>
    openedAt === null ? "closed" : o.clock.now() - openedAt >= o.openMs ? "half-open" : "open";
  return {
    state,
    async call<T>(fn: () => Promise<T>): Promise<T> {
      const s = state();
      if (s === "open" || (s === "half-open" && probing)) throw new Error("circuit open");
      const isProbe = s === "half-open";
      if (isProbe) probing = true;
      try {
        const value = await fn();
        failures = 0;
        openedAt = null;
        return value;
      } catch (err) {
        if (isProbe || ++failures >= o.failureThreshold) {
          openedAt = o.clock.now();
          failures = 0;
        }
        throw err;
      } finally {
        if (isProbe) probing = false;
      }
    },
  };
}

export function hedge<T>(o: { clock: Clock; hedgeAfterMs: number; attempt: (signal: AbortSignal) => Promise<T> }) {
  return new Promise<T>((resolve, reject) => {
    const controllers: AbortController[] = [];
    let settled = false;
    let failures = 0;
    const start = () => {
      const c = new AbortController();
      const index = controllers.push(c) - 1;
      o.attempt(c.signal).then(
        (value) => {
          if (settled) return;
          settled = true;
          o.clock.clearTimeout(timer);
          controllers.forEach((other, i) => i !== index && other.abort());
          resolve(value);
        },
        (err) => {
          if (!settled && ++failures === 2) reject(err);
        },
      );
    };
    const timer = o.clock.setTimeout(() => !settled && start(), o.hedgeAfterMs);
    start();
  });
}
