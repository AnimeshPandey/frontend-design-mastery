import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const chapters = readdirSync(root)
  .filter((n) => /^\d{2}-/.test(n))
  .sort();

const clean = (s: string) => s.replace(/\t/g, " ").trim();
const rows = ["question\tanswer_hint\tfollow_up\ttags"];
const problems: string[] = [];

for (const name of chapters) {
  const readme = readFileSync(resolve(root, name, "README.md"), "utf8").replace(/\r\n/g, "\n");
  const section = readme.match(/## Interview angle\n([\s\S]*?)(?:\n## |\s*$)/)?.[1] ?? "";
  const tag = `ch${name.slice(0, 2)}`;
  let found = 0;
  for (const line of section.split("\n")) {
    const m = line.trim().match(/^\d+\.\s+(.*?)\s*\*Hint:\*\s*(.*?)\s*\*Follow-up:\*\s*(.*)$/);
    if (!m) continue;
    found++;
    rows.push([clean(m[1]!), clean(m[2]!), clean(m[3]!), tag].join("\t"));
  }
  if (found !== 8) problems.push(`${name}: ${found} parsable items (need 8 with *Hint:* and *Follow-up:*)`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

mkdirSync(resolve(root, "flashcards"), { recursive: true });
writeFileSync(resolve(root, "flashcards/frontend-design-mastery.tsv"), rows.join("\n") + "\n");
console.log(`Wrote ${rows.length - 1} flashcards.`);
