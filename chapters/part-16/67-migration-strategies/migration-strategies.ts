import type { Rng } from "../../../lib/rng.js";

export type Route = { id: number; name: string; traffic: number; defect: boolean };

export function makeRoutes(rng: Rng, n: number, defectRate: number): Route[] {
  const weights = Array.from({ length: n }, (_, rank) => 1 / (rank + 1));
  const total = weights.reduce((s, w) => s + w, 0);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order.map((rank, id) => ({ id, name: `/route-${id}`, traffic: weights[rank]! / total, defect: rng.next() < defectRate }));
}

export type Strategy = { order: "listed" | "busiest"; bigBang: boolean; canary: number };

export function sprintOf(routes: Route[], perSprint: number, s: Strategy, sprints: number): number[] {
  const ids = routes.map((r) => r.id);
  if (s.order === "busiest") ids.sort((a, b) => routes[b]!.traffic - routes[a]!.traffic);
  const out: number[] = [];
  ids.forEach((id, i) => (out[id] = s.bigBang ? sprints : Math.floor(i / perSprint) + 1));
  return out;
}

export type Outcome = { firstLive: number; migratedBy: number[]; meanMigrated: number; maxInFlight: number; worstExposure: number; rollbackRoutes: number };

export function simulate(routes: Route[], perSprint: number, s: Strategy, sprints: number): Outcome {
  const live = sprintOf(routes, perSprint, s, sprints);
  const migratedBy = Array.from({ length: sprints }, (_, i) => routes.reduce((sum, r) => sum + (live[r.id]! <= i + 1 ? r.traffic : 0), 0));
  let worst = 0;
  for (let sprint = 1; sprint <= sprints; sprint++) {
    const shipped = routes.filter((r) => live[r.id] === sprint && r.defect);
    worst = Math.max(worst, shipped.reduce((sum, r) => sum + r.traffic, 0) * s.canary);
  }
  return {
    firstLive: Math.min(...live),
    migratedBy,
    meanMigrated: migratedBy.reduce((a, b) => a + b, 0) / sprints,
    maxInFlight: s.bigBang ? Math.min(routes.length, perSprint * sprints) : perSprint,
    worstExposure: worst,
    rollbackRoutes: s.bigBang ? routes.length : 1,
  };
}

export type Task = { id: number; cost: number; traffic: number; deps: number[] };

export function orderedPlan(tasks: Task[], capacity: number): number[] {
  const plan: number[] = [];
  const unblocks = (t: Task) => tasks.reduce((s, o) => s + (plan[o.id] === undefined && o.deps.includes(t.id) ? o.traffic : 0), 0);
  let sprint = 1;
  let used = 0;
  let left = tasks.length;
  while (left) {
    const ready = tasks.filter((t) => plan[t.id] === undefined && t.cost <= capacity - used && t.deps.every((d) => plan[d] !== undefined));
    if (!ready.length) {
      if (used === 0) throw new Error("a task does not fit in one sprint");
      [sprint, used] = [sprint + 1, 0];
      continue;
    }
    const score = (t: Task) => (t.traffic + unblocks(t)) / t.cost;
    const best = ready.reduce((a, b) => (score(b) > score(a) ? b : a));
    plan[best.id] = sprint;
    used += best.cost;
    left--;
  }
  return plan;
}

export function createRamp(opts: { stages: number[]; minRequests: number; maxErrorRate: number }) {
  let stage = 0;
  let requests = 0;
  let errors = 0;
  let state: "ramping" | "done" | "rolled back" = "ramping";
  return {
    share: () => (state === "rolled back" ? 0 : opts.stages[stage]!),
    state: () => state,
    record(ok: boolean) {
      if (state !== "ramping") return;
      requests++;
      if (!ok) errors++;
      if (requests < opts.minRequests) return;
      if (errors / requests > opts.maxErrorRate) state = "rolled back";
      else if (stage === opts.stages.length - 1) state = "done";
      else [stage, requests, errors] = [stage + 1, 0, 0];
    },
  };
}


export const STAY = 0.8;
export const PAGE_LOAD_MS = 600;

export function sections(rng: Rng, n: number, count: number): number[] {
  return Array.from({ length: n }, () => rng.int(0, count - 1));
}

export const SLICES = [
  { how: "big bang, everything in the last sprint", kind: "bigBang" },
  { how: "strangler, routes in listed order", kind: "listed" },
  { how: "strangler, busiest routes first", kind: "busiest" },
  { how: "strangler, by section, busiest section first", kind: "busiestSection" },
  { how: "strangler, by section, quietest section first", kind: "quietestSection" },
] as const;
export type Slice = (typeof SLICES)[number];

export function sliceSprints(routes: Route[], area: number[], perSprint: number, s: Slice, sprints: number): number[] {
  if (s.kind === "bigBang" || s.kind === "listed" || s.kind === "busiest") {
    return sprintOf(routes, perSprint, { order: s.kind === "busiest" ? "busiest" : "listed", bigBang: s.kind === "bigBang", canary: 1 }, sprints);
  }
  const load: number[] = [];
  for (const r of routes) load[area[r.id]!] = (load[area[r.id]!] ?? 0) + r.traffic;
  const sign = s.kind === "busiestSection" ? 1 : -1;
  const ids = routes.map((r) => r.id).sort((a, b) => sign * (load[area[b]!]! - load[area[a]!]!) || area[a]! - area[b]! || routes[b]!.traffic - routes[a]!.traffic);
  const out: number[] = [];
  ids.forEach((id, i) => (out[id] = Math.floor(i / perSprint) + 1));
  return out;
}

// Next page: same section with chance STAY, else anywhere, by traffic.
export function pageLoadShare(routes: Route[], area: number[], live: number[], sprint: number): number {
  const split = new Map<number, { now: number; old: number }>();
  let now = 0;
  let old = 0;
  for (const r of routes) {
    const s = split.get(area[r.id]!) ?? { now: 0, old: 0 };
    if (live[r.id]! <= sprint) {
      s.now += r.traffic;
      now += r.traffic;
    } else {
      s.old += r.traffic;
      old += r.traffic;
    }
    split.set(area[r.id]!, s);
  }
  let share = (1 - STAY) * 2 * now * old;
  for (const s of split.values()) share += (STAY * 2 * s.now * s.old) / (s.now + s.old);
  return share;
}

export function seams(routes: Route[], area: number[], perSprint: number, s: Slice, sprints: number) {
  const live = sliceSprints(routes, area, perSprint, s, sprints);
  const loads: number[] = [];
  let moved = 0;
  for (let k = 1; k <= sprints; k++) {
    loads.push(pageLoadShare(routes, area, live, k));
    moved += routes.reduce((sum, r) => sum + (live[r.id]! <= k ? r.traffic : 0), 0);
  }
  const mean = loads.reduce((a, b) => a + b, 0) / sprints;
  const round = (x: number) => Math.round(x * 1000) / 1000;
  return { meanMoved: round(moved / sprints), meanPageLoads: round(mean), worstPageLoads: round(Math.max(...loads)), waitPer1000: Math.round(mean * PAGE_LOAD_MS) };
}
