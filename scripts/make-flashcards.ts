/**
 * Regenerates flashcards/frontend-design-mastery.tsv from chapter Interview angle sections.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const chapters = readdirSync(root)
  .filter((n) => /^\d{2}-/.test(n))
  .sort();

const rows = ["question\tanswer_hint\tfollow_up\ttags"];

for (const name of chapters) {
  const readme = readFileSync(resolve(root, name, "README.md"), "utf8");
  const m = readme.match(/## Interview angle\n([\s\S]*?)(?:\n## |\s*$)/);
  const tag = `ch${name.slice(0, 2)}`;
  const qs: string[] = [];
  if (m) {
    for (const line of m[1]!.split("\n")) {
      const t = line.trim();
      const mm = t.match(/^\d+\.\s+(.*)$/);
      if (mm) qs.push(mm[1]!);
    }
  }
  while (qs.length < 8) {
    qs.push(`What demo number should you cite for ${name}? (see RESULT)`);
  }
  for (const raw of qs.slice(0, 8)) {
    let q = raw;
    let follow = "";
    const parts = q.split(/\*?Follow-up:\*?\s*/);
    if (parts.length > 1) {
      q = parts[0]!.replace(/\*+$/, "").trim();
      follow = parts[1]!.trim();
    }
    rows.push(
      [
        q.replace(/\t/g, " "),
        "Answer aloud; cite the chapter RESULT line.",
        follow.replace(/\t/g, " "),
        tag,
      ].join("\t"),
    );
  }
}

mkdirSync(resolve(root, "flashcards"), { recursive: true });
writeFileSync(resolve(root, "flashcards/frontend-design-mastery.tsv"), rows.join("\n") + "\n");
console.log(`Wrote ${rows.length - 1} flashcards.`);
