import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { listChapters } from "./paths.js";

type Concept = { concept: string; chapter: string; also: string[]; category: string; terms: string[] };

const ROOT = resolve(import.meta.dirname, "..");
const concepts = JSON.parse(readFileSync(join(ROOT, "concepts.json"), "utf8")) as Concept[];
const dirs = listChapters().map((c) => c.rel);
const norm = (s: string) => s.toLowerCase().replace(/[`*]/g, "").replace(/[’‘]/g, "'");

const problems: string[] = [];
const seen = new Set<string>();
for (const c of concepts) {
  const key = `${c.chapter}|${c.concept}`;
  if (seen.has(key)) problems.push(`duplicate row: ${c.concept} (${c.chapter})`);
  seen.add(key);
  if (!c.terms.length) problems.push(`${c.concept}: no terms`);
  for (const ch of [c.chapter, ...c.also]) {
    if (!dirs.some((d) => d.split("/").pop()!.startsWith(`${ch}-`))) problems.push(`${c.concept}: chapter ${ch} does not exist`);
  }
  const dir = dirs.find((d) => d.split("/").pop()!.startsWith(`${c.chapter}-`));
  const file = dir && join(ROOT, dir, "README.md");
  if (!file || !existsSync(file)) continue;
  const text = norm(readFileSync(file, "utf8"));
  const missing = c.terms.filter((t) => !text.includes(t));
  if (missing.length) problems.push(`${dir}: "${c.concept}" missing ${missing.map((t) => `"${t}"`).join(", ")}`);
}
for (const d of dirs) {
  const name = d.split("/").pop()!;
  if (Number(name.split("-")[0]) >= 42 && !concepts.some((c) => name.startsWith(`${c.chapter}-`))) {
    problems.push(`${d}: no concepts.json rows`);
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\nConcept check failed: ${problems.length} problem(s).`);
  process.exit(1);
}
console.log(`OK: ${concepts.length} concepts appear in their chapter READMEs.`);
