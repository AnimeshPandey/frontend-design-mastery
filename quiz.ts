/**
 * Quick self-check across the curriculum.
 *   npm run quiz
 *
 * Answers print after each prompt when run interactively; this CLI
 * also supports --answers for a flash pass.
 */
const bank = [
  {
    q: "200 keys in 2s, debounce 300ms after last key — how many fetches?",
    a: "1 (chapter 01)",
  },
  {
    q: "Three independent 200ms requests with await-in-loop — total ms?",
    a: "600 (chapter 07)",
  },
  {
    q: "50k rows, viewport 600px, row 36px, overscan 3, mid-list — ~DOM nodes?",
    a: "23 (chapter 11)",
  },
  {
    q: "macrotask vs microtask: which drains first after the current stack?",
    a: "Microtasks (Promise.then / queueMicrotask) before next macrotask (chapter 02)",
  },
  {
    q: "Layout thrash: read offsetHeight then write style in a tight loop — fix?",
    a: "Batch reads then writes (or rAF); avoid interleaved forced reflows (chapter 04)",
  },
  {
    q: "Stale response after abort: what must you ignore?",
    a: "Results from aborted/superseded requests (chapter 08)",
  },
  {
    q: "Optimistic UI rolled back — what should the user see?",
    a: "Previous confirmed state + error signal (chapter 10)",
  },
  {
    q: "XSS via innerHTML of user text — safer default?",
    a: "textContent / sanitized markup; never trust raw HTML (chapter 22)",
  },
  {
    q: "SSR HTML mismatches client first paint — symptom?",
    a: "Hydration mismatch / warning; UI flicker or broken event handlers (chapter 26)",
  },
  {
    q: "Web Vitals: which metric tracks visual stability?",
    a: "CLS — Cumulative Layout Shift (chapter 20)",
  },
] as const;

const showAnswers = process.argv.includes("--answers");

console.log("frontend-design-mastery quiz (10 questions)\n");
bank.forEach((item, i) => {
  console.log(`${i + 1}. ${item.q}`);
  if (showAnswers) console.log(`   → ${item.a}`);
  else console.log("   (think, then re-run with --answers)\n");
});
if (!showAnswers) {
  console.log("\nReveal: npm run quiz -- --answers");
  console.log("Demos:  npm run demo -- NN   Study: STUDY_PLAN.md");
}
