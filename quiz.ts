/**
 * Curriculum quiz — 4 MCQs per chapter.
 *
 *   npm run quiz              # 10 random
 *   npm run quiz -- 01        # chapter 01 only
 *   npm run quiz -- --level L5 # one difficulty level (L3 easy … L6 expert)
 *   npm run quiz -- --all     # every question
 *   npm run quiz -- --answers # show answers (with any mode)
 */
import { readFileSync, readdirSync } from "node:fs";
import { QUESTIONS, type Q } from "./quiz/questions.js";

const DIFFICULTY: Record<string, string> = { L3: "easy", L4: "medium", L5: "hard", L6: "expert" };
const levelOf = new Map(
  readdirSync(import.meta.dirname)
    .filter((d) => /^\d{2}-/.test(d))
    .map((d) => [d.slice(0, 2), /^> Level: (L[3-6])/m.exec(readFileSync(`${import.meta.dirname}/${d}/README.md`, "utf8"))?.[1] ?? "L3"]),
);

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]!;
    a[i] = a[j]!;
    a[j] = tmp;
  }
  return a;
}

const args = process.argv.slice(2).filter((a) => a !== "--");
const showAnswers = args.includes("--answers");
const all = args.includes("--all");
const chapter = args.find((a) => /^\d{1,2}$/.test(a));
const level = args.find((a) => /^L[3-6]$/.test(a));

let pool: Q[] = level ? QUESTIONS.filter((q) => levelOf.get(q[0]) === level) : QUESTIONS;
if (chapter) {
  const padded = chapter.padStart(2, "0");
  pool = QUESTIONS.filter((q) => q[0] === padded);
}
if (!all && !chapter) {
  pool = shuffle(pool).slice(0, 10);
}

console.log(
  `frontend-design-mastery quiz — ${pool.length} of ${QUESTIONS.length} questions\n`,
);

let i = 0;
for (const [ch, prompt, options, answerIndex, explanation] of pool) {
  i += 1;
  const lv = levelOf.get(ch) ?? "L3";
  console.log(`${i}. [ch${ch} · ${lv} ${DIFFICULTY[lv]}] ${prompt}`);
  options.forEach((opt, idx) => {
    const mark =
      showAnswers && idx === answerIndex ? "→" : " ";
    console.log(`   ${mark} ${String.fromCharCode(65 + idx)}. ${opt}`);
  });
  if (showAnswers) console.log(`   (${explanation})\n`);
  else console.log("");
}

if (!showAnswers) {
  console.log("Reveal: npm run quiz -- --answers");
  console.log("By chapter: npm run quiz -- 13");
  console.log("By level: npm run quiz -- --level L5");
  console.log("All: npm run quiz -- --all");
}
