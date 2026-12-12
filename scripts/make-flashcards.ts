import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { listChapters } from "./paths.js";

const root = resolve(import.meta.dirname, "..");
const listed = listChapters();
const chapters = listed.map((c) => c.name);
const rels = new Map(listed.map((c) => [c.name, c.rel]));

const DIFFICULTY: Record<string, string> = { L3: "easy", L4: "medium", L5: "hard", L6: "expert" };
const clean = (s: string) => s.replace(/\t/g, " ").trim();
const html = (s: string) => clean(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rows = ["question\tanswer_hint\tfollow_up\ttags"];
const anki = [
  "#separator:tab",
  "#html:true",
  "#notetype:Basic",
  "#deck:Frontend Design Mastery",
  "#columns:Front\tBack\tTags\tGUID",
  "#tags column:3",
  "#guid column:4",
];
const problems: string[] = [];

for (const name of chapters) {
  const readme = readFileSync(resolve(root, rels.get(name)!, "README.md"), "utf8").replace(/\r\n/g, "\n");
  const section = readme.match(/## Interview angle\n([\s\S]*?)(?:\n## |\s*$)/)?.[1] ?? "";
  const level = /^> Level: (L[3-6])/m.exec(readme)?.[1];
  if (!level) problems.push(`${name}: no "> Level:" line`);
  const tag = `ch${name.split("-")[0]} level::${level} difficulty::${DIFFICULTY[level ?? ""]}`;
  let found = 0;
  for (const line of section.split("\n")) {
    const m = line.trim().match(/^\d+\.\s+(.*?)\s*\*Hint:\*\s*(.*?)\s*\*Follow-up:\*\s*(.*)$/);
    if (!m) continue;
    found++;
    rows.push([clean(m[1]!), clean(m[2]!), clean(m[3]!), tag].join("\t"));
    anki.push([html(m[1]!), `${html(m[2]!)}<br><br><i>Follow-up:</i> ${html(m[3]!)}`, `fdm ${tag}`, `fdm-${name.split("-")[0]}-${found}`].join("\t"));
  }
  if (found !== 8) problems.push(`${name}: ${found} parsable items (need 8 with *Hint:* and *Follow-up:*)`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

mkdirSync(resolve(root, "flashcards"), { recursive: true });
writeFileSync(resolve(root, "flashcards/frontend-design-mastery.tsv"), rows.join("\n") + "\n");
writeFileSync(resolve(root, "flashcards/frontend-design-mastery.anki.txt"), anki.join("\n") + "\n");
console.log(`Wrote ${rows.length - 1} flashcards.`);
