import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const vitest = join(ROOT, "node_modules", "vitest", "vitest.mjs");
const report = join(tmpdir(), `fdm-progress-${process.pid}.json`);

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
const rows = files
  .map((f) => {
    const chapter = basename(dirname(f.name));
    const total = f.assertionResults.length;
    const passed = f.assertionResults.filter((a) => a.status === "passed").length;
    return { chapter, passed, total };
  })
  .sort((a, b) => parseInt(a.chapter) - parseInt(b.chapter));

const width = Math.max(...rows.map((r) => r.chapter.length));
for (const r of rows) {
  const mark = r.passed === r.total ? "done" : r.passed > 0 ? "partial" : "";
  console.log(`${r.chapter.padEnd(width)}  ${r.passed}/${r.total}  ${mark}`);
}
const solved = rows.reduce((s, r) => s + r.passed, 0);
const total = rows.reduce((s, r) => s + r.total, 0);
const chapters = rows.filter((r) => r.passed === r.total).length;
console.log(`\n${solved}/${total} challenges solved; ${chapters}/${rows.length} chapters complete.`);
writeFileSync(join(ROOT, ".progress.json"), `${JSON.stringify({ solved, total, chapters: rows }, null, 2)}\n`);
