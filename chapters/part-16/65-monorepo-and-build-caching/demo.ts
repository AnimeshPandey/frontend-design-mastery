import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { affected, apiAffected, criticalPath, makespan, makeWorkspace, randomCommit, type Change } from "./monorepo-and-build-caching.js";

const WORKERS = 8;
const COMMITS = 300;
const API_SHARE = 0.3;
const ws = makeWorkspace(mulberry32(65));
const N = ws.length;
const everything = new Set(ws.map((p) => p.id));
const total = ws.reduce((s, p) => s + p.seconds, 0);

const strategies = [
  { name: "rebuild everything", build: (_: Change[]) => everything },
  { name: "affected only (changed + dependents)", build: (cs: Change[]) => affected(ws, cs.map((c) => c.pkg)) },
  { name: "content-hash cache on dependency APIs", build: (cs: Change[]) => apiAffected(ws, cs) },
];

const target = ws[0]!;
const one = (api: boolean) =>
  strategies.map((s) => {
    const set = s.build([{ pkg: target.id, api }]);
    return [s.name, set.size, N - set.size, `${makespan(ws, set, WORKERS)} s`];
  });

section(`MODEL: a ${N}-package workspace (10 utils, 20 libs, 20 features, 10 apps), 5–60 s per build, ${WORKERS} workers`);
section(`[1/3] One commit changes ${target.name}, which ${affected(ws, [target.id]).size - 1} packages depend on, directly or not`);
const internal = one(false);
const api = one(true);
table(["strategy", "built", "skipped", "wall time"], [
  ...internal.slice(0, 2),
  [`${internal[2]![0]}, internal change`, ...internal[2]!.slice(1)],
  [`${api[2]![0]}, API change`, ...api[2]!.slice(1)],
]);

const rng = mulberry32(6_500);
const commits = Array.from({ length: COMMITS }, () => randomCommit(rng, N, API_SHARE));
const runs = strategies.map((s) => {
  let built = 0;
  let wall = 0;
  for (const c of commits) {
    const set = s.build(c);
    built += set.size;
    wall += makespan(ws, set, WORKERS);
  }
  return { name: s.name, built: built / COMMITS, hit: 1 - built / (COMMITS * N), wall: wall / COMMITS };
});
section(`[2/3] ${COMMITS} commits touching 1–3 packages, ${API_SHARE * 100}% of changes alter a public API`);
table(
  ["strategy", "mean built", "builds skipped", "mean wall time"],
  runs.map((r) => [r.name, r.built.toFixed(1), `${(r.hit * 100).toFixed(1)}%`, `${r.wall.toFixed(0)} s`]),
);

const cp = criticalPath(ws, everything);
const full8 = makespan(ws, everything, WORKERS);
const bound = Math.max(cp, Math.ceil(total / WORKERS));
section("[3/3] A full rebuild: what more workers can and cannot buy");
table(["schedule", "wall time"], [
  ["1 worker (sum of all builds)", `${total} s`],
  [`${WORKERS} workers, packages in id order`, `${full8} s`],
  [`lower bound: max(critical path, total / ${WORKERS})`, `${bound} s`],
  ["unlimited workers (critical path)", `${cp} s`],
]);

const [all, aff, hash] = runs;
result([
  `one change to ${target.name}: affected-only builds ${internal[1]![1]} of ${N} packages; an API-keyed cache builds ${internal[2]![1]} for an internal change, ${api[2]![1]} for an API change.`,
  `over ${COMMITS} commits: rebuild-all ${all!.built.toFixed(0)} builds a commit, affected-only ${aff!.built.toFixed(1)}, API-keyed cache ${hash!.built.toFixed(1)} (${(hash!.hit * 100).toFixed(1)}% of builds skipped, ${hash!.wall.toFixed(0)} s against ${all!.wall.toFixed(0)} s).`,
  `a full rebuild takes ${total} s on one worker and ${full8} s on ${WORKERS}; no number of workers beats the ${cp} s critical path.`,
]);
