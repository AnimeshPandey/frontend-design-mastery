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
