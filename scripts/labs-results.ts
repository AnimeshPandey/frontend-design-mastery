import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

type Spec = { title: string; tests: { projectName: string; results: { status: string }[] }[] };
type Suite = { file: string; title: string; specs?: Spec[]; suites?: Suite[] };

const raw = JSON.parse(readFileSync(process.argv[2] ?? "labs/raw-results.json", "utf8")) as { suites: Suite[]; stats: { startTime: string } };
const specs = (s: Suite): Spec[] => [...(s.specs ?? []), ...(s.suites ?? []).flatMap(specs)];
const labs = raw.suites
  .map((file) => ({
    chapter: file.file.match(/(?:^|\/)(\d{2,3})-[a-z0-9-]+\//)?.[1] ?? "",
    file: file.file,
    checks: specs(file).map((s) => ({
      title: s.title,
      ...Object.fromEntries(s.tests.map((t) => [t.projectName, t.results.at(-1)?.status ?? "skipped"])),
    })),
  }))
  .sort((a, b) => Number(a.chapter) - Number(b.chapter));
const version = (createRequire(import.meta.url)("@playwright/test/package.json") as { version: string }).version;
writeFileSync("labs/results.json", JSON.stringify({ run: raw.stats.startTime.slice(0, 10), playwright: version, labs }, null, 2) + "\n");
console.log(`labs/results.json: ${labs.length} labs, ${labs.reduce((n, l) => n + l.checks.length, 0)} checks`);
