/**
 * Fail if a chapter README demo-output block differs from a real demo run.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = resolve(import.meta.dirname, "..");
const BLOCK =
  /<!-- demo-output:start -->\s*```[a-z]*\r?\n([\s\S]*?)```\s*<!-- demo-output:end -->/;

function normalise(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trimEnd()
    .split("\n")
    .map((l) => l.replace(/\s+$/g, ""));
}

function chapterDirs(): string[] {
  return readdirSync(ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{2,3}-[a-z0-9-]+$/.test(d.name))
    .map((d) => d.name)
    .sort();
}

function designDirs(): string[] {
  const designsRoot = join(ROOT, "designs");
  if (!existsSync(designsRoot)) return [];
  return readdirSync(designsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{2,3}-[a-z0-9-]+$/.test(d.name))
    .map((d) => join("designs", d.name))
    .sort();
}

function runDemo(relDir: string): string {
  const demo = join(ROOT, relDir, "demo.ts");
  const tsxCli = join(ROOT, "node_modules", "tsx", "dist", "cli.mjs");
  if (!existsSync(tsxCli)) {
    throw new Error("tsx is not installed (node_modules/tsx/dist/cli.mjs missing)");
  }
  const result = spawnSync(process.execPath, [tsxCli, demo], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, FORCE_COLOR: "0", TZ: "UTC", npm_config_loglevel: "silent" },
    timeout: 60_000,
  });
  if (result.status !== 0) {
    throw new Error(
      `${relDir}: demo failed\n${result.stderr || result.stdout || result.error}`,
    );
  }
  return result.stdout ?? "";
}

const problems: string[] = [];
const targets = [...chapterDirs(), ...designDirs()];
for (const relDir of targets) {
  const readmePath = join(ROOT, relDir, "README.md");
  let readme: string;
  try {
    readme = readFileSync(readmePath, "utf8");
  } catch {
    problems.push(`${relDir}: missing README.md`);
    continue;
  }
  const m = readme.match(BLOCK);
  if (!m) {
    problems.push(`${relDir}: expected 1 demo-output block`);
    continue;
  }
  let actual: string[];
  try {
    actual = normalise(runDemo(relDir));
  } catch (e) {
    problems.push(String(e));
    continue;
  }
  const expected = normalise(m[1] ?? "");
  if (expected.join("\n") !== actual.join("\n")) {
    problems.push(
      `${relDir}: README output differs from demo\n--- expected ---\n${expected.join("\n")}\n--- actual ---\n${actual.join("\n")}`,
    );
  }
}

if (problems.length) {
  console.error(problems.join("\n\n"));
  process.exit(1);
}
console.log(
  `OK: ${chapterDirs().length} chapter + ${designDirs().length} design README demos match.`,
);
void pathToFileURL;
