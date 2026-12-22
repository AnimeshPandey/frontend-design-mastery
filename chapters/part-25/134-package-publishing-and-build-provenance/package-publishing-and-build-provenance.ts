import type { Rng } from "../../../lib/rng.js";

const exp = (rng: Rng, mean: number) => -Math.log(1 - rng.next()) * mean;

export type Maintainer = { packages: number[]; installsPerDay: number; laptop: boolean; recentToken: boolean; github: boolean };
export type Ecosystem = { maintainers: Maintainer[]; dependents: number[][] };

// A compromise lands on a laptop 60% of the time; github: a stolen GitHub token can push to the branch that publishes.
export function ecosystem(rng: Rng, n: number): Ecosystem {
  const maintainers: Maintainer[] = [];
  let next = 0;
  for (let i = 0; i < n; i++) {
    const count = 1 + Math.floor(rng.next() * 4);
    maintainers.push({
      packages: Array.from({ length: count }, () => next++),
      installsPerDay: 0.3 + rng.next() * 0.6,
      laptop: rng.next() < 0.6,
      recentToken: rng.next() < 0.25,
      github: rng.next() < 0.2,
    });
  }
  const dependents = Array.from({ length: next }, () => Array.from({ length: 1 + Math.floor(rng.next() * 3) }, () => Math.floor(rng.next() * n)));
  return { maintainers, dependents };
}

export const PUBLISHING = [
  { how: "long-lived tokens on laptops and in CI", mode: "classic" },
  { how: "granular tokens that expire after 7 days", mode: "granular" },
  { how: "2FA on every local publish, tokens only in CI", mode: "2fa" },
  { how: "trusted publishing from CI, tokens disallowed", mode: "trusted" },
  { how: "plus a release environment that needs a reviewer", mode: "reviewed" },
] as const;
export type Publishing = (typeof PUBLISHING)[number];

export function canPublish(m: Maintainer, p: Publishing) {
  if (p.mode === "classic") return true;
  if (p.mode === "granular") return !m.laptop || m.recentToken;
  if (p.mode === "2fa") return !m.laptop;
  if (p.mode === "trusted") return m.github;
  return false;
}

// Seeds infect 5 maintainers; the registry removes infected versions after 7 days.
export function spread(eco: Ecosystem, p: Publishing, rng: Rng, days = 7) {
  const n = eco.maintainers.length;
  const infectedAt = new Array<number>(n).fill(Infinity);
  const poisoned = new Set<number>();
  for (let i = 0; i < 5; i++) infectedAt[Math.floor(rng.next() * n)] = 0;
  for (let day = 0; day < days; day++) {
    for (let i = 0; i < n; i++) {
      if (infectedAt[i] !== day || !canPublish(eco.maintainers[i]!, p)) continue;
      for (const pkg of eco.maintainers[i]!.packages) poisoned.add(pkg);
    }
    for (const pkg of poisoned) {
      for (const j of eco.dependents[pkg]!) {
        if (infectedAt[j]! <= day) continue;
        if (rng.next() < eco.maintainers[j]!.installsPerDay) infectedAt[j] = day + 1;
      }
    }
  }
  return { maintainers: infectedAt.filter((t) => t <= days).length, packages: poisoned.size };
}

export type Bad = { lifetime: number; runtime: boolean; hadProvenance: boolean; merge: number };

// Most malicious versions are pulled within hours, some last days; a quarter carry their payload in runtime code.
export function badVersions(rng: Rng, n: number): Bad[] {
  return Array.from({ length: n }, () => ({
    lifetime: rng.next() < 0.7 ? exp(rng, 6) : exp(rng, 96),
    runtime: rng.next() < 0.25,
    hadProvenance: rng.next() < 0.3,
    merge: 1 + rng.next() * 71,
  }));
}

export const INSTALLS = [
  { how: "caret ranges and no lockfile in CI", lockfile: false, scripts: true, minAgeH: 0, trust: false },
  { how: "lockfile, a bot proposes updates within an hour", lockfile: true, scripts: true, minAgeH: 0, trust: false },
  { how: "plus a 1-day minimum release age", lockfile: true, scripts: true, minAgeH: 24, trust: false },
  { how: "plus dependency install scripts blocked except an allowlist", lockfile: true, scripts: false, minAgeH: 24, trust: false },
  { how: "plus refusing versions with weaker trust evidence", lockfile: true, scripts: false, minAgeH: 24, trust: true },
  { how: "a 7-day minimum release age instead", lockfile: true, scripts: false, minAgeH: 168, trust: true },
] as const;
export type Install = (typeof INSTALLS)[number];

const CI_RUNS_PER_HOUR = 50 / 24;
const BOT_PR_RUNS = 3;

export function install(bs: Bad[], s: Install, securityFixes: number) {
  let ciRuns = 0;
  let shipped = 0;
  for (const b of bs) {
    if (s.trust && b.hadProvenance) continue;
    const proposedAt = s.lockfile ? Math.max(1, s.minAgeH) : 0;
    if (b.lifetime <= proposedAt) continue;
    if (!b.runtime && s.scripts) ciRuns += s.lockfile ? BOT_PR_RUNS : Math.round(b.lifetime * CI_RUNS_PER_HOUR);
    const mergedAt = s.lockfile ? proposedAt + b.merge : 0;
    if (b.runtime && mergedAt < b.lifetime) shipped++;
    if (!b.runtime && s.scripts && s.lockfile && mergedAt < b.lifetime) ciRuns += Math.round((b.lifetime - mergedAt) * CI_RUNS_PER_HOUR);
  }
  return { ciRuns, shipped, fixDelayDays: (securityFixes * s.minAgeH) / 24 };
}

export const PROVENANCE_SHARE = 0.3;
export const MOVED_REPO_SHARE = 0.02;

export type Update = { kind: "legitimate" | "token" | "attacker-ci" | "own-workflow"; hadProvenance: boolean; built: "none" | "same" | "other" };

const ATTACK_BUILT = { token: "none", "attacker-ci": "other", "own-workflow": "same" } as const;

// A legitimate update built in another repository means the repository moved.
export function updates(rng: Rng, legitimate: number, perAttack: number): Update[] {
  const make = (kind: Update["kind"]): Update => {
    const hadProvenance = kind === "own-workflow" || rng.next() < PROVENANCE_SHARE;
    const built = kind !== "legitimate" ? ATTACK_BUILT[kind] : !hadProvenance ? "none" : rng.next() < MOVED_REPO_SHARE ? "other" : "same";
    return { kind, hadProvenance, built };
  };
  return [
    ...Array.from({ length: legitimate }, () => make("legitimate")),
    ...(["token", "attacker-ci", "own-workflow"] as const).flatMap((k) => Array.from({ length: perAttack }, () => make(k))),
  ];
}

export const VERIFY = [
  { how: "signatures and attestations verified (npm audit signatures)", require: false, pin: false },
  { how: "provenance required on every package", require: true, pin: false },
  { how: "repository pinned once a package has provenance", require: false, pin: true },
  { how: "both: provenance required and the repository pinned", require: true, pin: true },
] as const;
export type Verify = (typeof VERIFY)[number];

export function accepts(u: Update, v: Verify) {
  if (v.require && u.built === "none") return false;
  return !(v.pin && u.hadProvenance && u.built !== "same");
}

export function verify(us: Update[], v: Verify) {
  const installed = (kind: Update["kind"]) => us.filter((u) => u.kind === kind && accepts(u, v)).length;
  return { token: installed("token"), attackerCi: installed("attacker-ci"), ownWorkflow: installed("own-workflow"), refused: us.filter((u) => u.kind === "legitimate" && !accepts(u, v)).length };
}
