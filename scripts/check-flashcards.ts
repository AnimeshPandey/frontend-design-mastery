import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const chapters = readdirSync(root).filter((n) => /^\d{2,3}-/.test(n));
const expected = chapters.length * 8;
const tsv = readFileSync(resolve(root, "flashcards/frontend-design-mastery.tsv"), "utf8");
const rows = tsv
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .filter(Boolean);

if (rows.length !== expected) {
  console.error(
    `Flashcard count ${rows.length} != 8 × ${chapters.length} chapters (${expected})`,
  );
  process.exit(1);
}
const untagged = rows.filter((r) => !/\tch\d{2,3} level::L[3-6] difficulty::(easy|medium|hard|expert)$/.test(r));
if (untagged.length) {
  console.error(`${untagged.length} flashcards lack a level and difficulty tag; run npm run flashcards`);
  process.exit(1);
}
const anki = readFileSync(resolve(root, "flashcards/frontend-design-mastery.anki.txt"), "utf8").trim().split(/\r?\n/);
const notes = anki.filter((l) => !l.startsWith("#"));
const guids = new Set(notes.map((l) => l.split("\t")[3]));
if (!anki[0]?.startsWith("#separator:tab") || notes.length !== expected || guids.size !== expected || notes.some((l) => l.split("\t").length !== 4)) {
  console.error(`Anki export out of date or malformed (${notes.length} notes, ${guids.size} unique GUIDs); run npm run flashcards`);
  process.exit(1);
}
console.log(`OK: ${rows.length} flashcards (8 × ${chapters.length}), tagged by level, and ${notes.length} Anki notes.`);
