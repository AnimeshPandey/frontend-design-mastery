import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const vitest = join(ROOT, "node_modules", "vitest", "vitest.mjs");
const report = join(tmpdir(), `fdm-challenges-${process.pid}.json`);

type File = { name: string; message?: string; assertionResults: { status: string }[] };

const run = (only: string[] = []): File[] | undefined => {
  rmSync(report, { force: true });
  spawnSync(
    process.execPath,
    [vitest, "run", "--config", "vitest.challenges.config.ts", "--reporter=json", `--outputFile=${report}`, ...only],
    { cwd: ROOT, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0" } },
  );
  return existsSync(report) ? (JSON.parse(readFileSync(report, "utf8")) as { testResults: File[] }).testResults : undefined;
};

let files = run();
if (!files) {
  console.error("Challenge run produced no report.");
  process.exit(1);
}

// Under load a worker can crash before collecting tests; retry those files alone.
const unrun = files.filter((f) => !f.assertionResults.length).map((f) => f.name);
if (unrun.length) {
  const again = run(unrun) ?? [];
  files = files.map((f) => again.find((g) => g.name === f.name) ?? f);
}

const rel = (f: File) => f.name.replace(ROOT, "");
const broken = files.filter((f) => !f.assertionResults.length);
const spoiled = files.filter((f) => f.assertionResults.length && !f.assertionResults.some((a) => a.status === "failed"));

if (!files.length) console.error("No challenge files ran.");
for (const f of broken) console.error(`${rel(f)} ran no tests: ${f.message?.split("\n")[0] ?? "no message"}`);
if (spoiled.length) console.error(`Challenge files with no failing test (solved on main?): ${spoiled.map(rel).join(", ")}`);
if (!files.length || broken.length || spoiled.length) process.exit(1);
console.log(`OK: every challenge file fails on a clean tree (${files.length} files).`);
