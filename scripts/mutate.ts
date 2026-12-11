import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { mulberry32 } from "../lib/rng.js";

const ROOT = resolve(import.meta.dirname, "..");
const BASELINE = join(ROOT, "mutation-baseline.json");
const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => (args.includes(name) ? args[args.indexOf(name) + 1]! : fallback);
const seed = Number(flag("--seed", "1"));
const sample = Number(flag("--chapters", "6"));
const perFile = Number(flag("--mutants", "8"));
const update = args.includes("--update");

const SWAPS: [RegExp, string][] = [
  [/ === /g, " !== "],
  [/ !== /g, " === "],
  [/ <= /g, " < "],
  [/ >= /g, " > "],
  [/ < /g, " <= "],
  [/ > /g, " >= "],
  [/ \+ /g, " - "],
  [/ - /g, " + "],
  [/ && /g, " || "],
  [/ \|\| /g, " && "],
  [/\btrue\b/g, "false"],
  [/\bfalse\b/g, "true"],
];

const rng = mulberry32(seed);
const chapters = readdirSync(ROOT).filter((d) => /^\d{2,3}-/.test(d)).sort((a, b) => parseInt(a) - parseInt(b));
const picked = new Set<string>();
while (picked.size < Math.min(sample, chapters.length)) picked.add(chapters[rng.int(0, chapters.length - 1)]!);
const models = [...picked].sort().flatMap((d) => readdirSync(join(ROOT, d)).filter((f) => f.endsWith(".ts") && !/\.(test|spec)\.ts$/.test(f) && f !== "demo.ts").map((f) => `${d}/${f}`));
const targets = [...readdirSync(join(ROOT, "lib")).filter((f) => f.endsWith(".ts") && f !== "index.ts").map((f) => `lib/${f}`), ...models];

function mutants(src: string): { line: number; from: string; code: string }[] {
  const out: { line: number; from: string; code: string }[] = [];
  const lines = src.split("\n");
  lines.forEach((text, i) => {
    const t = text.trim();
    if (t.startsWith("//") || t.startsWith("*") || t.startsWith("import ") || /^(export )?(type|interface) /.test(t)) return;
    for (const [re, to] of SWAPS) {
      for (const m of text.matchAll(re)) {
        const before = text.slice(0, m.index);
        if ((before.match(/["'`]/g)?.length ?? 0) % 2) continue;
        const next = [...lines];
        next[i] = before + to + text.slice(m.index! + m[0].length);
        out.push({ line: i + 1, from: `col ${m.index! + 1}: ${m[0].trim()} → ${to.trim()}`, code: next.join("\n") });
      }
    }
  });
  return out;
}

// A mutant that loops forever hits the timeout and counts as killed.
const killedBy = (file: string) => spawnSync(process.execPath, [join(ROOT, "node_modules/vitest/vitest.mjs"), "related", "--run", "--bail", "1", file], { cwd: ROOT, stdio: "ignore", timeout: 30_000 }).status !== 0;

const results: Record<string, { killed: number; total: number; survivors: string[] }> = {};
for (const file of targets) {
  const path = join(ROOT, file);
  const original = readFileSync(path, "utf8");
  const all = mutants(original);
  const pick = mulberry32([...file].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
  const chosen = all.length <= perFile ? all : Array.from({ length: perFile }, () => all.splice(pick.int(0, all.length - 1), 1)[0]!);
  const r = (results[file] = { killed: 0, total: chosen.length, survivors: [] as string[] });
  const restore = () => writeFileSync(path, original);
  process.once("SIGINT", () => (restore(), process.exit(130)));
  try {
    for (const m of chosen) {
      writeFileSync(path, m.code);
      if (killedBy(file)) r.killed++;
      else r.survivors.push(`line ${m.line} ${m.from}`);
    }
  } finally {
    restore();
  }
  console.log(`${file}: ${r.killed}/${r.total} killed${r.survivors.length ? `; survived ${r.survivors.join(", ")}` : ""}`);
}

const killed = Object.values(results).reduce((a, r) => a + r.killed, 0);
const total = Object.values(results).reduce((a, r) => a + r.total, 0);
const score = total ? Math.round((killed / total) * 1000) / 10 : 100;
const baseline: Record<string, number> = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : {};
const drops = Object.entries(results).filter(([f, r]) => r.total && baseline[f] !== undefined && (r.killed / r.total) * 100 < baseline[f]! - 0.05);
console.log(`\nMutation score ${score}% (${killed}/${total}) over ${targets.length} files, seed ${seed}.`);
for (const [f, r] of drops) console.log(`Below baseline: ${f} ${Math.round((r.killed / r.total) * 1000) / 10}% < ${baseline[f]}%`);
if (update) {
  for (const [f, r] of Object.entries(results)) if (r.total) baseline[f] = Math.max(baseline[f] ?? 0, Math.round((r.killed / r.total) * 1000) / 10);
  writeFileSync(BASELINE, JSON.stringify(Object.fromEntries(Object.entries(baseline).sort()), null, 2) + "\n");
}
process.exitCode = drops.length ? 1 : 0;
