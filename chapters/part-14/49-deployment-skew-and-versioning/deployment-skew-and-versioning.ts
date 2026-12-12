import type { Rng } from "../../../lib/rng.js";

const MIN = 60_000;
const HOUR = 60 * MIN;

export type Navigation = { at: number; needsNewChunk: boolean; callsChangedApi: boolean };
export type Session = { start: number; end: number; navigations: Navigation[] };

/** Sessions open at deploy time t = 0, with navigations every few minutes until they end. */
export function openSessions(rng: Rng, count: number, longestMs = 8 * HOUR): Session[] {
  const out: Session[] = [];
  while (out.length < count) {
    const length = Math.round(MIN + (longestMs - MIN) * rng.next() ** 3);
    const start = -Math.round(rng.next() * length);
    const navigations: Navigation[] = [];
    for (let t = start + rng.int(1, 10) * MIN; t < start + length; t += rng.int(1, 10) * MIN) {
      navigations.push({ at: t, needsNewChunk: rng.next() < 0.3, callsChangedApi: rng.next() < 0.2 });
    }
    out.push({ start, end: start + length, navigations });
  }
  return out;
}

export type Strategy = {
  name: string;
  oldAssetsKeptMs: number;
  oldApiKeptMs: number;
  pollEveryMs: number | null;
};

export function simulateDeploy(sessions: Session[], s: Strategy) {
  let after = 0;
  let failed = 0;
  let sessionsHit = 0;
  for (const session of sessions) {
    const detectedAt = s.pollEveryMs === null ? Infinity : s.pollEveryMs;
    let upgraded = false;
    let hit = false;
    for (const nav of session.navigations) {
      const t = nav.at;
      if (t < 0) continue;
      after++;
      if (upgraded) continue;
      if (t >= detectedAt) {
        upgraded = true;
        continue;
      }
      if ((nav.needsNewChunk && t >= s.oldAssetsKeptMs) || (nav.callsChangedApi && t >= s.oldApiKeptMs)) {
        failed++;
        hit = true;
      }
    }
    if (hit) sessionsHit++;
  }
  return { navigations: after, failed, failedPct: (100 * failed) / Math.max(1, after), sessionsHit };
}

export const longestRemaining = (sessions: Session[]) => Math.max(0, ...sessions.map((s) => s.end));

export const STRATEGIES: Strategy[] = [
  { name: "delete old assets, break API", oldAssetsKeptMs: 0, oldApiKeptMs: 0, pollEveryMs: null },
  { name: "keep old assets 1 h, N-1 API 1 h", oldAssetsKeptMs: HOUR, oldApiKeptMs: HOUR, pollEveryMs: null },
  { name: "keep 1 h + version poll 5 min", oldAssetsKeptMs: HOUR, oldApiKeptMs: HOUR, pollEveryMs: 5 * MIN },
];

export { HOUR, MIN };
