/**
 * Curriculum quiz — 4 MCQs × 41 chapters = 164.
 *
 *   npm run quiz              # 10 random
 *   npm run quiz -- 01        # chapter 01 only
 *   npm run quiz -- --all     # every question
 *   npm run quiz -- --answers # show answers (with any mode)
 */
import { QUESTIONS, type Q } from "./quiz/questions.js";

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

let pool: Q[] = QUESTIONS;
if (chapter) {
  const padded = chapter.padStart(2, "0");
  pool = QUESTIONS.filter((q) => q[0] === padded);
}
if (!all && !chapter) {
  pool = shuffle(pool).slice(0, 10);
} else if (all && !chapter) {
  pool = QUESTIONS;
}

console.log(
  `frontend-design-mastery quiz — ${pool.length} of ${QUESTIONS.length} questions\n`,
);

let i = 0;
for (const [ch, prompt, options, answerIndex, explanation] of pool) {
  i += 1;
  console.log(`${i}. [ch${ch}] ${prompt}`);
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
  console.log("All: npm run quiz -- --all");
}
