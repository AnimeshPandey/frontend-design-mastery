import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const chapters = readdirSync(root).filter((n) => /^\d{2}-/.test(n));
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
console.log(`OK: ${rows.length} flashcards (8 × ${chapters.length}).`);
