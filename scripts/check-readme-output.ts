/**
 * Fail if a chapter README demo-output block differs from a real demo run.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const BLOCK =
  /<!-- demo-output:start -->\s*```[a-z]*\r?\n([\s\S]*?)```\s*<!-- demo-output:end -->/;

function normalise(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .trimEnd()
    .split("\n")
    .map((l) => l.replace(/\s+$/g, ""));
}

function chapterDirs(): string[] {
  return readdirSync(ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{2}-[a-z0-9-]+$/.test(d.name))
    .map((d) => d.name)
    .sort();
}

function runDemo(chapter: string): string {
  const demo = join(ROOT, chapter, "demo.ts");
  const result = spawnSync("npx", ["tsx", demo], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, FORCE_COLOR: "0", TZ: "UTC" },
    timeout: 60_000,
  });
  if (result.status !== 0) {
    throw new Error(`${chapter}: demo failed\n${result.stderr}`);
  }
  return result.stdout ?? "";
}

const problems: string[] = [];
for (const chapter of chapterDirs()) {
  const readmePath = join(ROOT, chapter, "README.md");
  let readme: string;
  try {
    readme = readFileSync(readmePath, "utf8");
  } catch {
    problems.push(`${chapter}: missing README.md`);
    continue;
  }
  const m = readme.match(BLOCK);
  if (!m) {
    problems.push(`${chapter}: expected 1 demo-output block`);
    continue;
  }
  let actual: string[];
  try {
    actual = normalise(runDemo(chapter));
  } catch (e) {
    problems.push(String(e));
    continue;
  }
  const expected = normalise(m[1] ?? "");
  if (expected.join("\n") !== actual.join("\n")) {
    problems.push(
      `${chapter}: README output differs from demo\n--- expected ---\n${expected.join("\n")}\n--- actual ---\n${actual.join("\n")}`,
    );
  }
}

if (problems.length) {
  console.error(problems.join("\n\n"));
  process.exit(1);
}
console.log(`OK: ${chapterDirs().length} chapter README demos match.`);
