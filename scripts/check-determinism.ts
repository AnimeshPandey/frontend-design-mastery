import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { listChapters } from "./paths.js";

const ROOT = resolve(import.meta.dirname, "..");
const BANNED: [RegExp, string][] = [
  [/\bDate\.now\s*\(/, "Date.now()"],
  // Only the form that reads the clock; `new Date(0)` is fixed, and demos also run under two time zones.
  [/\bnew\s+Date\s*\(\s*\)/, "new Date()"],
  [/\bperformance\.now\s*\(/, "performance.now()"],
  [/\bMath\.random\s*\(/, "Math.random()"],
  [/\bcrypto\.(getRandomValues|randomUUID)\s*\(/, "crypto randomness"],
  [/(?<![.\w])set(Timeout|Interval)\s*\(/, "a real timer"],
];
const ALLOWED = new Set(["lib/clock.ts"]);

const strip = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/`(?:\\.|[^`\\])*`/g, "``")
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''");

const folders = (base: string) =>
  existsSync(base)
    ? readdirSync(base, { withFileTypes: true })
        .filter((d) => d.isDirectory() && /^\d{2,3}-[a-z0-9-]+$/.test(d.name))
        .map((d) => join(base, d.name))
    : [];
const demoDirs = [...listChapters().map((c) => c.dir), ...folders(join(ROOT, "designs"))].sort();

const problems: string[] = [];
for (const dir of [...demoDirs, join(ROOT, "lib")]) {
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".ts") || /\.(test|spec)\.ts$/.test(f)) continue;
    const rel = relative(ROOT, join(dir, f)).split("\\").join("/");
    if (ALLOWED.has(rel)) continue;
    const lines = strip(readFileSync(join(dir, f), "utf8")).split("\n");
    lines.forEach((line, i) => {
      for (const [re, what] of BANNED) if (re.test(line)) problems.push(`${rel}:${i + 1} uses ${what}; inject Clock or Rng from lib/`);
    });
  }
}

const tsxCli = join(ROOT, "node_modules", "tsx", "dist", "cli.mjs");
const TIMEOUT_MS = 180_000;
const runOnce = (demo: string, tz: string) =>
  spawnSync(process.execPath, [tsxCli, demo], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, FORCE_COLOR: "0", TZ: tz, LANG: tz === "UTC" ? "en_US.UTF-8" : "de_DE.UTF-8" },
    timeout: TIMEOUT_MS,
  });
// A run killed by the timeout on a loaded machine gets one retry before it counts.
const run = (demo: string, tz: string) => {
  const r = runOnce(demo, tz);
  return r.status === 0 ? r : runOnce(demo, tz);
};
for (const dir of demoDirs) {
  const demo = join(dir, "demo.ts");
  if (!existsSync(demo)) continue;
  const a = run(demo, "UTC");
  const b = run(demo, "Pacific/Chatham");
  const failed = [a, b].find((r) => r.status !== 0);
  const timedOut = (failed?.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT";
  if (failed) problems.push(`${relative(ROOT, dir)}: demo ${timedOut ? `ran past ${TIMEOUT_MS / 1000} s twice` : `exited ${failed.status}`}`);
  else if (a.stdout !== b.stdout) problems.push(`${relative(ROOT, dir)}: demo output differs between two runs (TZ and locale changed)`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\nDeterminism check failed: ${problems.length} problem(s).`);
  process.exit(1);
}
console.log(`OK: no wall-clock or random APIs; ${demoDirs.length} demos print the same output twice.`);
