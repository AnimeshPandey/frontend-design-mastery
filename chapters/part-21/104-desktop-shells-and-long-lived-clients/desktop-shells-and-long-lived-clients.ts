import type { Rng } from "../../../lib/rng.js";

export type Capability = "files" | "shell" | "network" | "secrets" | "ui";
export const HANDLERS: { channel: string; capability: Capability; neededByUi: boolean }[] = [
  { channel: "open-external", capability: "shell", neededByUi: true },
  { channel: "save-download", capability: "files", neededByUi: true },
  { channel: "read-file", capability: "files", neededByUi: false },
  { channel: "spawn-helper", capability: "shell", neededByUi: false },
  { channel: "auth-token", capability: "secrets", neededByUi: false },
  { channel: "fetch-proxy", capability: "network", neededByUi: true },
  { channel: "show-notification", capability: "ui", neededByUi: true },
  { channel: "set-badge", capability: "ui", neededByUi: true },
  { channel: "get-version", capability: "ui", neededByUi: true },
  { channel: "store-get", capability: "ui", neededByUi: true },
  { channel: "store-set", capability: "ui", neededByUi: true },
  { channel: "open-devtools", capability: "ui", neededByUi: false },
];

export const GOALS: Record<string, string[]> = {
  "run a program": ["spawn-helper", "open-external"],
  "read a file": ["read-file"],
  "write a file": ["save-download"],
  "steal the session token": ["auth-token"],
  "reach the internal network": ["fetch-proxy"],
};

export const SHELLS = ["Node.js in the page", "context isolation, preload exposes ipcRenderer", "one preload function per channel the UI needs", "the same, handlers validate arguments and sender"] as const;
export type Shell = (typeof SHELLS)[number];

export function exposure(how: Shell): { callable: string[]; dangerous: string[]; goals: string[] } {
  const callable = how === SHELLS[0] || how === SHELLS[1] ? HANDLERS.map((h) => h.channel) : HANDLERS.filter((h) => h.neededByUi).map((h) => h.channel);
  const dangerous = callable.filter((c) => HANDLERS.find((h) => h.channel === c)!.capability !== "ui");
  const goals = how === SHELLS[0] ? Object.keys(GOALS) : how === SHELLS[3] ? [] : Object.keys(GOALS).filter((g) => GOALS[g]!.some((c) => callable.includes(c)));
  return { callable, dangerous, goals };
}

export function payloads(rng: Rng, n: number): string[] {
  const goals = Object.keys(GOALS);
  return Array.from({ length: n }, () => goals[Math.floor(rng.next() * goals.length)]!);
}

export const RELEASE_DAYS = 14;
export const DAYS = 180;
export const PROMPT_AFTER = 3;
export const PROMPT_ACCEPT = 0.08;
export const MAX_BEHIND = 2;

export function restartRates(rng: Rng, n: number): number[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return r < 0.4 ? 0.7 : r < 0.8 ? 1 / 7 : 1 / 45;
  });
}

export const UPDATES = ["install on the next restart", "also ask to restart 3 days after a release", "also block versions more than 2 releases behind"] as const;
export type Update = (typeof UPDATES)[number];

export function updates(rng: Rng, rates: number[], how: Update): { latestShare: number; maxBehind: number; supportFor995: number; forcedPer1000: number } {
  const v = rates.map(() => 0);
  const counts: number[][] = [];
  let forced = 0;
  for (let d = 0; d < DAYS; d++) {
    const latest = Math.floor(d / RELEASE_DAYS);
    const since = d - latest * RELEASE_DAYS;
    rates.forEach((rate, i) => {
      if (v[i] === latest) return;
      if (rng.next() < rate) v[i] = latest;
      else if (how !== UPDATES[0] && since >= PROMPT_AFTER && rng.next() < PROMPT_ACCEPT) v[i] = latest;
      else if (how === UPDATES[2] && latest - v[i]! > MAX_BEHIND) {
        v[i] = latest;
        if (d >= DAYS / 2) forced++;
      }
    });
    if (d < DAYS / 2) continue;
    const behind: number[] = [];
    for (const x of v) behind[latest - x] = (behind[latest - x] ?? 0) + 1;
    counts.push(Array.from(behind, (c) => c ?? 0));
  }
  const n = rates.length;
  const window = (c: number[]) => {
    let sum = 0;
    for (let k = 0; k < c.length; k++) if ((sum += c[k]!) / n >= 0.995) return k + 1;
    return c.length;
  };
  return {
    latestShare: counts.reduce((a, c) => a + c[0]! / n, 0) / counts.length,
    maxBehind: Math.max(...counts.map((c) => c.length - 1)),
    supportFor995: Math.max(...counts.map(window)),
    forcedPer1000: (forced / n) * 1000 / ((DAYS / 2) / 30),
  };
}

export const BASE_MB = 350;
export const WORKSPACE_MB = 150;
export const CRASH_MB = 4096;
export const ACTIVE_H = 10;
export const IDLE_RELOAD_MB = 1500;

export const MEMORY = ["all workspaces loaded, never reloaded", "reload while idle overnight above 1.5 GB", "the same, hidden workspaces discarded after an hour"] as const;
export type Memory = (typeof MEMORY)[number];

export function memory(rng: Rng, rates: number[], how: Memory, days: number): { peakP95: number; crashesPer1000: number; idleReloads: number } {
  const peaks: number[] = [];
  let crashes = 0;
  let reloads = 0;
  for (const rate of rates) {
    const workspaces = 1 + Math.floor(rng.next() * 4);
    const leak = 6 * -Math.log(1 - rng.next());
    const loaded = how === MEMORY[2] ? 1 : workspaces;
    const base = BASE_MB + WORKSPACE_MB * loaded;
    let mb = base;
    let peak = base;
    for (let d = 0; d < days; d++) {
      mb += leak * loaded * ACTIVE_H;
      if (mb > CRASH_MB) {
        crashes++;
        mb = base + leak * loaded * ACTIVE_H * rng.next();
      }
      peak = Math.max(peak, mb);
      if (rng.next() < rate) mb = base;
      else if (how !== MEMORY[0] && mb > IDLE_RELOAD_MB) {
        reloads++;
        mb = base;
      }
    }
    peaks.push(peak);
  }
  peaks.sort((a, b) => a - b);
  return { peakP95: peaks[Math.floor(peaks.length * 0.95)]!, crashesPer1000: (crashes / rates.length) * 1000 * (30 / days), idleReloads: reloads / rates.length * (30 / days) };
}
