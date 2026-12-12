import type { Rng } from "../../../lib/rng.js";

export const DOMAINS = [
  { name: "checkout", share: 0.25 },
  { name: "search", share: 0.2 },
  { name: "catalog", share: 0.2 },
  { name: "account", share: 0.15 },
  { name: "analytics", share: 0.1 },
  { name: "content", share: 0.1 },
];
export const LAYERS = ["components", "state", "pages", "api"];
export const SHARED = ["design-system", "http-client", "router", "i18n"];
export const MODULES = [...DOMAINS.flatMap((d) => LAYERS.map((l) => `${d.name}/${l}`)), ...SHARED];

export type PR = { modules: string[] };

export function history(rng: Rng, n: number): PR[] {
  return Array.from({ length: n }, () => {
    let x = rng.next();
    const domain = DOMAINS.find((d) => (x -= d.share) < 0) ?? DOMAINS[DOMAINS.length - 1]!;
    const count = 1 + (rng.next() < 0.6 ? 1 : 0) + (rng.next() < 0.3 ? 1 : 0);
    const picked = new Set<string>();
    while (picked.size < count) picked.add(`${domain.name}/${LAYERS[rng.int(0, 3)]}`);
    if (rng.next() < 0.12) picked.add(`${DOMAINS[rng.int(0, DOMAINS.length - 1)]!.name}/${LAYERS[rng.int(0, 3)]}`);
    if (rng.next() < 0.15) picked.add(SHARED[rng.int(0, SHARED.length - 1)]!);
    return { modules: [...picked].sort() };
  });
}

export type Ownership = Record<string, string>;

export const byLayer: Ownership = Object.fromEntries(
  MODULES.map((m) => {
    const layer = m.split("/")[1] ?? m;
    const team = { components: "UI components", "design-system": "UI components", state: "state and data", "http-client": "state and data", pages: "pages and routing", router: "pages and routing", i18n: "pages and routing", api: "API clients" }[layer]!;
    return [m, team];
  }),
);

export function crossTeam(prs: PR[], own: Ownership) {
  const teams = prs.map((p) => new Set(p.modules.map((m) => own[m]!)).size);
  return { share: teams.filter((t) => t >= 2).length / prs.length, meanTeams: teams.reduce((a, b) => a + b, 0) / prs.length, leadDays: teams.reduce((a, t) => a + 1 + 1.5 * (t - 1), 0) / prs.length };
}

export function coChange(prs: PR[]) {
  const count = new Map<string, number>();
  const pair = new Map<string, number>();
  for (const p of prs) {
    for (const m of p.modules) count.set(m, (count.get(m) ?? 0) + 1);
    for (let i = 0; i < p.modules.length; i++)
      for (let j = i + 1; j < p.modules.length; j++) {
        const k = `${p.modules[i]}|${p.modules[j]}`;
        pair.set(k, (pair.get(k) ?? 0) + 1);
      }
  }
  return (a: string, b: string) => {
    const both = pair.get(a < b ? `${a}|${b}` : `${b}|${a}`) ?? 0;
    return both / ((count.get(a) ?? 0) + (count.get(b) ?? 0) - both || 1);
  };
}

export function cluster(prs: PR[], modules: string[], threshold: number): string[][] {
  const sim = coChange(prs);
  let groups = modules.map((m) => [m]);
  for (;;) {
    let best = { i: -1, j: -1, s: threshold };
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        let total = 0;
        for (const a of groups[i]!) for (const b of groups[j]!) total += sim(a, b);
        const s = total / (groups[i]!.length * groups[j]!.length);
        if (s > best.s) best = { i, j, s };
      }
    if (best.i < 0) return groups.map((g) => [...g].sort()).sort((a, b) => a[0]!.localeCompare(b[0]!));
    groups[best.i] = [...groups[best.i]!, ...groups[best.j]!];
    groups = groups.filter((_, k) => k !== best.j);
  }
}

export function ownershipFromClusters(groups: string[][]): Ownership {
  const own: Ownership = {};
  for (const g of groups) for (const m of g) own[m] = g.length === 1 ? "platform" : `team owning ${g[0]!.split("/")[0]}`;
  return own;
}

export const viaReleases = (prs: PR[]): PR[] =>
  prs.map((p) => {
    const product = p.modules.filter((m) => !SHARED.includes(m));
    return { modules: product.length ? product : p.modules };
  });

export function rebalance(prs: PR[], own: Ownership, maxSwaps: number) {
  const current = { ...own };
  const crossing = (o: Ownership) => prs.filter((p) => new Set(p.modules.map((m) => o[m])).size >= 2).length;
  const swaps: [string, string][] = [];
  const names = Object.keys(current).sort();
  let now = crossing(current);
  while (swaps.length < maxSwaps) {
    let best: { a: string; b: string; score: number } | null = null;
    for (let i = 0; i < names.length; i++)
      for (let j = i + 1; j < names.length; j++) {
        const [a, b] = [names[i]!, names[j]!];
        if (current[a] === current[b]) continue;
        const trial = { ...current, [a]: current[b]!, [b]: current[a]! };
        const score = crossing(trial);
        if (score < now && (!best || score < best.score)) best = { a, b, score };
      }
    if (!best) break;
    [current[best.a], current[best.b]] = [current[best.b]!, current[best.a]!];
    swaps.push([best.a, best.b]);
    now = best.score;
  }
  return { swaps, share: now / prs.length };
}

export function teamApiViolations(deps: [string, string][], own: Ownership, allowed: string[]) {
  const out = new Set<string>();
  for (const [from, to] of deps) {
    for (const m of [from, to]) if (!own[m]) out.add(`unowned: ${m}`);
    if (!own[from] || !own[to] || own[from] === own[to]) continue;
    const link = `${own[from]} -> ${own[to]}`;
    if (!allowed.includes(link)) out.add(`${from} -> ${to} (${link})`);
  }
  return [...out].sort();
}
