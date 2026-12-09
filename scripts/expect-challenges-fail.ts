import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const vitest = join(ROOT, "node_modules", "vitest", "vitest.mjs");
const report = join(tmpdir(), `fdm-challenges-${process.pid}.json`);

spawnSync(
  process.execPath,
  [vitest, "run", "--config", "vitest.challenges.config.ts", "--reporter=json", `--outputFile=${report}`],
  { cwd: ROOT, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0" } },
);

if (!existsSync(report)) {
  console.error("Challenge run produced no report.");
  process.exit(1);
}

type File = { name: string; assertionResults: { status: string }[] };
const files = (JSON.parse(readFileSync(report, "utf8")) as { testResults: File[] }).testResults;
const spoiled = files.filter((f) => !f.assertionResults.some((a) => a.status === "failed"));

if (!files.length || spoiled.length) {
  console.error(
    `Challenge files with no failing test (solved on main?): ${spoiled.map((f) => f.name.replace(ROOT, "")).join(", ") || "none ran"}`,
  );
  process.exit(1);
}
console.log(`OK: every challenge file fails on a clean tree (${files.length} files).`);
