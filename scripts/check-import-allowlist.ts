import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { listChapters } from "./paths.js";

const ROOT = resolve(import.meta.dirname, "..");
const CHAPTER_EDGES: Record<string, string[]> = { "13": ["01", "08"] };
const BANNED = /^(react|react-dom|vue|svelte|lodash|rxjs|@tanstack\/.*)$/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    return p.endsWith(".ts") ? [p] : [];
  });
}

const problems: string[] = [];
const owners = [
  ...listChapters().map((c) => c.rel),
  ...readdirSync(join(ROOT, "designs"))
    .filter((n) => /^\d{2,3}-[a-z0-9-]+$/.test(n))
    .map((n) => `designs/${n}`),
];

for (const owner of owners) {
  const isDesign = owner.startsWith("designs/");
  const num = owner.split("/").pop()!.split("-")[0]!;
  for (const file of walk(join(ROOT, owner))) {
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(/(?:from|import\()\s*["']([^"']+)["']/g)) {
      const spec = m[1]!;
      const where = `${relative(ROOT, file)} -> ${spec}`;
      if (!spec.startsWith(".")) {
        if (BANNED.test(spec)) problems.push(`${where}: framework import`);
        continue;
      }
      const target = relative(ROOT, resolve(dirname(file), spec)).split(sep);
      const top = target[0] === "chapters" ? target.slice(0, 3).join("/") : target[0]!;
      if (top === "lib" || (!isDesign && top === owner)) continue;
      if (isDesign) {
        if (top === "designs") {
          if (`designs/${target[1]}` !== owner) problems.push(`${where}: design imports another design`);
        } else if (!top.startsWith("chapters/") && top !== "lib") problems.push(`${where}: outside chapters and lib`);
        continue;
      }
      if (top === "designs") problems.push(`${where}: chapter imports a design`);
      else if (top.startsWith("chapters/") && top !== owner) {
        if (!(CHAPTER_EDGES[num] ?? []).includes(top.split("/").pop()!.split("-")[0]!)) problems.push(`${where}: chapter-to-chapter import not allowed`);
      }
    }
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`OK: import allowlist holds for ${owners.length} chapter/design folders.`);
