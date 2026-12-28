import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { diagramAlt, diagramBoxes, diagramSvg } from "./diagram.js";
import { listChapters } from "./paths.js";

const ROOT = resolve(import.meta.dirname, "..");
const HEADINGS = [
  "The problem",
  "How it works",
  "The code",
  "Run it",
  "Trade-offs",
  "How it's done in production",
  "Interview angle",
  "Red flags",
  "Challenges",
  "Go further",
];
const BOILERPLATE = [
  "Shipping the “obvious” approach without a metric",
  "Ignoring the challenge APIs until production pages",
  "Patterns mirror browser APIs and common libraries",
  "See interview prompts and red flags",
  "Adjacent chapters in STUDY_PLAN",
  "Re-run the demo after changing one constant",
];
const MOCK_BANNED = ["PrimarySurface", "assume a concrete answer", "Say assumptions out loud"];
const LEVEL_LINE = /^> Level: L[3-6] · Part ([1-9]|[12][0-9]) · Builds on: (all|none|\d{2,3}(, \d{2,3})*)$/m;
const SOLUTIONS_URL = "https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/";
const LEVELS = ["Senior", "Staff", "Principal"];

const violations = new Map<string, string[]>();
const fail = (rule: string, where: string, detail: string) => {
  const list = violations.get(rule) ?? [];
  list.push(`${where}: ${detail}`);
  violations.set(rule, list);
};

const norm = (s: string) => s.replace(/[’‘]/g, "'");
const words = (s: string) => s.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;

function sections(md: string): Map<string, string> {
  const out = new Map<string, string>();
  let name: string | undefined;
  let buf: string[] = [];
  const flush = () => {
    if (name !== undefined) out.set(name, buf.join("\n"));
  };
  for (const line of norm(md).split(/\r?\n/)) {
    const m = line.match(/^## (.+?)\s*$/);
    if (m) {
      flush();
      name = m[1]!;
      buf = [];
    } else buf.push(line);
  }
  flush();
  return out;
}

function numbered(body: string): string[] {
  return body
    .split("\n")
    .map((l) => l.trim().match(/^\d+\.\s+(.*)$/)?.[1])
    .filter((x): x is string => x !== undefined);
}

function bullets(body: string): string[] {
  return body
    .split("\n")
    .map((l) => l.trim().match(/^[-*]\s+(.*)$/)?.[1])
    .filter((x): x is string => x !== undefined);
}

function challengeNames(dir: string): Set<string> {
  const file = join(ROOT, dir, "challenges.test.ts");
  const names = new Set<string>();
  if (!existsSync(file)) return names;
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/(?:const\s*\{([^}]+)\}\s*=\s*await import\(|import\s*\{([^}]+)\}\s*from\s*["']\.\/)/g)) {
    for (const part of (m[1] ?? m[2])!.split(",")) {
      const id = part.split(":")[0]!.trim();
      if (id) names.add(id);
    }
  }
  return names;
}

function resultNumbers(dir: string): Set<string> {
  const md = readFileSync(join(ROOT, dir, "README.md"), "utf8");
  const block = md.match(/<!-- demo-output:start -->[\s\S]*?<!-- demo-output:end -->/)?.[0] ?? "";
  const result = block.match(/^RESULT:[\s\S]*?(?=\n```)/m)?.[0] ?? "";
  return new Set(result.match(/\d[\d,.]*/g)?.map((n) => n.replace(/[.,]+$/, "")) ?? []);
}

const listed = listChapters();
const chapters = listed.map((c) => c.rel);

for (const dir of chapters) {
  const md = readFileSync(join(ROOT, dir, "README.md"), "utf8");
  const sec = sections(md);
  const heads = [...sec.keys()];
  if (heads.join("|") !== HEADINGS.join("|")) {
    fail("headings", dir, `expected the 10 H2s in order, got: ${heads.join(", ")}`);
  }
  for (const name of ["The problem", "How it works", "Trade-offs"]) {
    const body = (sec.get(name) ?? "").replace(/!\[[^\]]*\]\([^)]*\)/g, "");
    const n = words(body);
    if (n < 30) fail("prose depth", dir, `"${name}" has ${n} words (need ≥30)`);
  }
  const qs = numbered(sec.get("Interview angle") ?? "");
  if (qs.length !== 8) fail("interview questions", dir, `${qs.length} items (need exactly 8)`);
  qs.forEach((q, i) => {
    const text = q.split(/\*Hint:\*|\*Follow-up:\*/)[0]!.trim();
    if (words(text) < 5) fail("interview questions", dir, `item ${i + 1} is a label, not a question: "${text}"`);
    if (!/\*Hint:\*\s*\S+(\s+\S+){4,}/.test(q)) fail("interview hints", dir, `item ${i + 1} has no *Hint:* of ≥5 words`);
    if (!/\*Follow-up:\*\s*\S+/.test(q)) fail("interview hints", dir, `item ${i + 1} has no *Follow-up:*`);
  });
  const flags = bullets(sec.get("Red flags") ?? "").length;
  if (flags < 4) fail("red flags", dir, `${flags} bullets (need ≥4)`);
  const links = new Set(
    (sec.get("How it's done in production") ?? "").match(/https:\/\/[^\s)>\]]+/g)?.map((u) => u.replace(/[.,;]+$/, "")),
  );
  if (links.size < 3) fail("production links", dir, `${links.size} distinct https links (need ≥3)`);
  const challenges = numbered(sec.get("Challenges") ?? "");
  const testFile = join(ROOT, dir, "challenges.test.ts");
  const blocks = existsSync(testFile) ? (readFileSync(testFile, "utf8").match(/^describe\(/gm)?.length ?? 0) : 0;
  if (challenges.length !== blocks) fail("challenge blocks", dir, `${challenges.length} challenges in README, ${blocks} describe blocks (the Casebook needs one each)`);
  if (!md.includes("](diagram.svg)") || !existsSync(join(ROOT, dir, "diagram.svg"))) {
    fail("diagram", dir, "How it works must embed diagram.svg from the chapter folder");
  } else {
    const heading = md.split("\n")[0]!.replace(/^# /, "");
    const svg = readFileSync(join(ROOT, dir, "diagram.svg"), "utf8");
    const boxes = diagramBoxes(svg);
    if (svg !== diagramSvg(heading, boxes)) fail("diagram", dir, "diagram.svg must be what scripts/diagram.ts draws for the README heading and its boxes");
    if (!md.includes(`![${diagramAlt(boxes)}](diagram.svg)`)) fail("diagram", dir, `embed the diagram as ![${diagramAlt(boxes)}](diagram.svg)`);
  }
  const levelPart = Number(LEVEL_LINE.exec(md)?.[1]);
  if (levelPart && `part-${String(levelPart).padStart(2, "0")}` !== dir.split("/")[1]) {
    fail("part folder", dir, `Level line says Part ${levelPart} but the folder is ${dir.split("/")[1]}`);
  }
  if (md.split(/\s+/).length < 750) fail("depth", dir, "README under 750 words");
  const unit = readdirSync(join(ROOT, dir)).find((f) => f.endsWith(".test.ts") && f !== "challenges.test.ts");
  if (!unit || !/\b(it|describe)\(\s*["'`][^"'`]*property/i.test(readFileSync(join(ROOT, dir, unit), "utf8"))) {
    fail("property test", dir, "no it()/describe() titled with \"property\" in the chapter's unit tests");
  }
  const known = challengeNames(dir);
  if (challenges.length !== 2) fail("challenges", dir, `${challenges.length} items (need exactly 2)`);
  challenges.forEach((c, i) => {
    const id = c.match(/`([A-Za-z_$][\w$]*)`/)?.[1];
    if (!id) fail("challenges", dir, `item ${i + 1} names no backticked function`);
    else if (!known.has(id)) fail("challenges", dir, `item ${i + 1} names \`${id}\`, not imported by challenges.test.ts`);
    // The Casebook's book sync reads each item as a bold title, then its text.
    if (!/^\*\*.+?\*\*:? \S/.test(c)) fail("challenges", dir, `item ${i + 1} must start with a bold title, as in **\`name\`**: what to build`);
  });
  if (!(sec.get("Challenges") ?? "").includes(`${SOLUTIONS_URL}${dir}`)) fail("solutions link", dir, `Challenges does not link ${SOLUTIONS_URL}${dir}`);
  if (!LEVEL_LINE.test(md)) fail("v2 level line", dir, "missing `> Level: L5 · Part 14 · Builds on: 17, 49` line");
  if (!/\*\*Model limits:\*\*\s*\S+/.test(sec.get("Trade-offs") ?? "")) fail("v2 model limits", dir, "Trade-offs has no **Model limits:** line");
  for (const f of readdirSync(join(ROOT, dir))) {
    if (/\.(md|ts)$/.test(f) && readFileSync(join(ROOT, dir, f), "utf8").includes("TODO(scaffold)")) {
      fail("scaffold markers", dir, `${f} still has TODO(scaffold) markers`);
    }
  }
  for (const img of md.matchAll(/!\[[^\]]*\]\(((?![a-z]+:)[^)\s]+)\)/g)) {
    if (!existsSync(join(ROOT, dir, img[1]!))) fail("diagram", dir, `${img[1]} does not exist`);
  }
  for (const s of BOILERPLATE) {
    if (norm(md).includes(norm(s))) fail("boilerplate", dir, `contains "${s}"`);
  }
}

const tsvPath = join(ROOT, "flashcards/frontend-design-mastery.tsv");
if (existsSync(tsvPath)) {
  const rows = readFileSync(tsvPath, "utf8").trim().split(/\r?\n/).slice(1);
  const seen = new Map<string, number>();
  for (const row of rows) {
    const [q = "", hint = "", follow = "", tag = ""] = row.split("\t");
    seen.set(hint, (seen.get(hint) ?? 0) + 1);
    if (words(hint) < 5) fail("flashcards", tag, `hint under 5 words: "${hint}"`);
    if (!follow.trim()) fail("flashcards", tag, `no follow_up for "${q}"`);
  }
  if (rows.length !== chapters.length * 8) fail("flashcards", "all", `${rows.length} rows (need 8 × ${chapters.length} chapters)`);
  for (const [hint, n] of seen) if (n > 1) fail("flashcards", "all", `hint repeated ${n}×: "${hint}"`);
} else fail("flashcards", "flashcards/frontend-design-mastery.tsv", "missing");

const { QUESTIONS } = (await import(pathToFileURL(join(ROOT, "quiz/questions.ts")).href)) as {
  QUESTIONS: [string, string, string[], number, string][];
};
// The Casebook parses the array as JSON (its sync script), so comments break it.
const quizSource = readFileSync(join(ROOT, "quiz/questions.ts"), "utf8");
const quizBody = quizSource.slice(quizSource.indexOf("= [", quizSource.indexOf("QUESTIONS")) + 2, quizSource.lastIndexOf("];") + 1);
try {
  JSON.parse(quizBody.replace(/,\s*\]$/, "]"));
} catch (error) {
  fail("quiz", "quiz/questions.ts", `the array must be plain JSON: ${(error as Error).message}`);
}
const perChapter = new Map<string, number>();
const slots = [0, 0, 0, 0];
const stems = new Map<string, Set<string>>();
const wrongUse = new Map<string, number>();
for (const [ch, prompt, options, answer] of QUESTIONS) {
  // The Casebook reads "<a" in a prompt or option as markup, so write generics in words.
  const markup = [prompt, ...options].find((s) => /<[a-z]/i.test(s));
  if (markup) fail("quiz", ch, `angle bracket before a letter: "${markup.slice(0, 60)}"`);
  perChapter.set(ch, (perChapter.get(ch) ?? 0) + 1);
  slots[answer] = (slots[answer] ?? 0) + 1;
  const stem = prompt.replace(/\b\d{2,3}\b/g, "NN");
  const set = stems.get(stem) ?? new Set<string>();
  set.add(ch);
  stems.set(stem, set);
  options.forEach((o, i) => {
    if (i !== answer) wrongUse.set(o, (wrongUse.get(o) ?? 0) + 1);
  });
}
for (const dir of chapters) {
  const ch = dir.split("/").pop()!.split("-")[0]!;
  const n = perChapter.get(ch) ?? 0;
  if (n !== 4) fail("quiz", ch, `${n} questions (need 4)`);
}
slots.forEach((n, i) => {
  if (QUESTIONS.length && n / QUESTIONS.length > 0.4) {
    fail("quiz", "answers", `slot ${i} holds ${n} of ${QUESTIONS.length} answers (max 40%)`);
  }
});
for (const [stem, set] of stems) if (set.size > 3) fail("quiz", "prompts", `stem used in ${set.size} chapters: "${stem}"`);
for (const [opt, n] of wrongUse) if (n > 3) fail("quiz", "options", `wrong option reused ${n}×: "${opt}"`);

const mockDir = join(ROOT, "interviews");
const mocks = readdirSync(mockDir).filter((f) => /^\d{2}-.+\.md$/.test(f)).sort();
mocks.forEach((f, i) => {
  if (Number(f.slice(0, 2)) !== i + 1) fail("mocks", f, `numbering gap: expected ${String(i + 1).padStart(2, "0")}`);
});
const levelsRubric = existsSync(join(mockDir, "LEVELS.md"));
for (const file of mocks) {
  const md = readFileSync(join(mockDir, file), "utf8");
  const sec = sections(md);
  const clarify = numbered(sec.get("Clarifying questions") ?? "").length;
  if (!sec.has("Time box") || !/\|\s*-+\s*\|/.test(sec.get("Time box") ?? "")) fail("mocks", file, "no time-box table");
  if (clarify < 8) fail("mocks", file, `${clarify} clarifying questions (need ≥8)`);
  if (bullets(sec.get("Red flags") ?? "").length < 5) fail("mocks", file, "red flags under 5");
  if (numbered(sec.get("Follow-ups") ?? "").length < 5) fail("mocks", file, "follow-ups under 5");
  const endpoints = md.match(/`(GET|POST|PUT|PATCH|DELETE) \/[^`]*`/g)?.length ?? 0;
  if (endpoints < 2) fail("mocks", file, `${endpoints} endpoints in code format (need ≥2)`);
  let good = 0;
  for (const item of (sec.get("Deep dives") ?? "").split(/\n(?=[-*] )/)) {
    const ref = item.match(/\.\.\/(chapters\/part-\d{2}\/\d{2,3}-[a-z0-9-]+)\//)?.[1];
    if (!ref || !existsSync(join(ROOT, ref, "README.md"))) continue;
    const nums = resultNumbers(ref);
    const hit = [...nums].some((n) => new RegExp(`(^|[^\\d])${n.replace(/\./g, "\\.")}($|[^\\d])`).test(item));
    if (hit) good++;
  }
  if (good < 3) fail("mocks", file, `${good} deep dives quote a RESULT number from the cited chapter (need ≥3)`);
  if (levelsRubric) {
    const body = sec.get("Level expectations") ?? "";
    for (const level of LEVELS) {
      const n = bullets(body).filter((b) => b.startsWith(`**${level}`)).length;
      if (n < 3) fail("mocks level expectations", file, `${n} **${level}** bullets (need ≥3)`);
    }
  }
  for (const s of MOCK_BANNED) if (md.includes(s)) fail("mocks", file, `contains generic text "${s}"`);
}

if (violations.size) {
  let total = 0;
  for (const [rule, list] of violations) {
    total += list.length;
    console.error(`\n[${rule}] ${list.length} violation(s)`);
    const limit = process.env.CONTRACT_ALL ? list.length : 40;
    for (const v of list.slice(0, limit)) console.error(`  ${v}`);
    if (list.length > limit) console.error(`  … ${list.length - limit} more (CONTRACT_ALL=1 shows all)`);
  }
  console.error(`\nContract check failed: ${total} violation(s) across ${violations.size} rule(s).`);
  process.exit(1);
}
console.log(`OK: contract holds for ${chapters.length} chapters, ${mocks.length} mocks, ${QUESTIONS.length} quiz questions.`);
