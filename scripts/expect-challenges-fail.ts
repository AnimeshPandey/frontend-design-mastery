/**
 * Pedagogical integrity: challenge suites must NOT be fully green on clean main.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const result = spawnSync(
  "npx",
  ["vitest", "run", "--config", "vitest.challenges.config.ts"],
  {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, FORCE_COLOR: "0" },
  },
);

const out = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
const failed = result.status !== 0;

if (!failed) {
  console.error(
    "Challenges unexpectedly passed. Do not commit solved challenges on main.",
  );
  process.exit(1);
}

console.log("OK: challenges fail on clean tree (as intended).");
void out;
