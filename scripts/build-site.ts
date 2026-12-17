import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";
import { marked, type Tokens } from "marked";
import { QUESTIONS } from "../quiz/questions.js";
import { listChapters } from "./paths.js";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, "_site");
const REPO = "https://github.com/AnimeshPandey/frontend-design-mastery/blob/main/";

function markdownFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith(".") || e.name.startsWith("_") || e.name === "node_modules") return [];
    const p = join(dir, e.name);
    return e.isDirectory() ? markdownFiles(p) : e.name.endsWith(".md") ? [relative(ROOT, p).split("\\").join("/")] : [];
  });
}

const BOOK = "https://frontendcasebook.com/book/";
const BOOK_PAGES: Record<string, string> = { "index.html": "", "interviews/index.html": "rounds/", "quiz.html": "quiz/", "flashcards.html": "cards/" };

// frontendcasebook.com/book/ is the main copy; only pages that exist there get a canonical link.
function canonical(at: string): string {
  const m = /^(interviews\/)?(\d{2,3}-[^/]+?)(?:\/index)?\.html$/.exec(at);
  const path = BOOK_PAGES[at] ?? (m && `${m[1] ? "rounds/" : ""}${m[2]}/`);
  return path == null ? "" : `<link rel="canonical" href="${BOOK}${path}">`;
}

const siteOf = (p: string) => p.replace(/^chapters\/part-\d{2}\/(?=\d{2,3}-)/, "").replace(/^chapters\/(?=part-\d{2}\/)/, "").replace(/^docs\//, "");
const pageOf = (md: string) => siteOf(md).replace(/(^|\/)README\.md$/, "$1index.md").replace(/\.md$/, ".html");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function rewrite(href: string, from: string): string {
  if (/^([a-z]+:|#|\/\/)/i.test(href)) return href;
  const [path, hash] = href.split("#") as [string, string?];
  const target = posix.normalize(posix.join(posix.dirname(from), path));
  const suffix = hash ? `#${hash}` : "";
  let mapped: string;
  if (target.endsWith(".md")) mapped = pageOf(target);
  else if (existsSync(join(ROOT, target, "README.md"))) mapped = pageOf(`${target.replace(/\/$/, "")}/README.md`);
  else if (target.startsWith("assets/")) mapped = target;
  else if (target.endsWith("/diagram.svg")) mapped = `assets/${posix.basename(posix.dirname(target))}.svg`;
  else return REPO + target + suffix;
  return (posix.relative(posix.dirname(pageOf(from)), mapped) || posix.basename(mapped)) + suffix;
}

const NAV = [
  ["index.html", "Home"],
  ["START_HERE.html", "Start here"],
  ["STUDY_PLAN.html", "Study plan"],
  ["CHEATSHEET.html", "Cheat sheet"],
  ["GLOSSARY.html", "Glossary"],
  ["quiz.html", "Quiz"],
  ["flashcards.html", "Flashcards"],
];
const CSS = `:root{color-scheme:light dark}body{font:16px/1.6 system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:1rem;color:#1a1a1a;background:#fff}
nav{display:flex;flex-wrap:wrap;gap:.25rem 1rem;padding:.5rem 0;border-bottom:1px solid #ddd;margin-bottom:1rem}
a{color:#0b57d0}pre{background:#f5f5f5;padding:.75rem;overflow-x:auto;border-radius:4px}code{font-size:.9em}
table{border-collapse:collapse;display:block;overflow-x:auto}th,td{border:1px solid #ddd;padding:.3rem .5rem;vertical-align:top}
img{max-width:100%}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:1rem;color:#555}
button{font:inherit;padding:.4rem .8rem;margin:.2rem .4rem .2rem 0}.card{border:1px solid #ddd;border-radius:6px;padding:1rem;margin:1rem 0}
@media (prefers-color-scheme:dark){body{background:#111;color:#e6e6e6}a{color:#8ab4f8}pre{background:#1e1e1e}th,td,nav,.card{border-color:#333}}`;

function page(title: string, at: string, body: string): string {
  const up = posix.relative(posix.dirname(at), ".") || ".";
  const nav = NAV.map(([href, label]) => `<a href="${up}/${href}">${label}</a>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Frontend Design Mastery</title>${canonical(at)}<style>${CSS}</style></head><body><nav aria-label="Site">${nav}</nav><main>${body}</main></body></html>\n`;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(ROOT, "assets"), join(OUT, "assets"), { recursive: true });
for (const c of listChapters()) cpSync(join(c.dir, "diagram.svg"), join(OUT, "assets", `${c.name}.svg`));

const files = markdownFiles(ROOT);
for (const md of files) {
  const src = readFileSync(join(ROOT, md), "utf8");
  const html = marked.parse(src, {
    async: false,
    gfm: true,
    walkTokens: (t) => {
      if (t.type === "link" || t.type === "image") (t as Tokens.Link).href = rewrite((t as Tokens.Link).href, md);
    },
  });
  const out = join(OUT, pageOf(md));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, page(/^# (.+)$/m.exec(src)?.[1] ?? md, pageOf(md), html));
}

const levels = Object.fromEntries(
  listChapters().map((c) => [c.num, /^> Level: (L[3-6])/m.exec(readFileSync(join(c.dir, "README.md"), "utf8"))?.[1] ?? "L3"]),
);
const quiz = QUESTIONS.map(([ch, prompt, options, answer, why]) => ({ ch, level: levels[ch], prompt, options, answer, why }));
const cards = readFileSync(join(ROOT, "flashcards/frontend-design-mastery.tsv"), "utf8").trim().split(/\r?\n/).slice(1).map((l) => {
  const [q, a, f, tags] = l.split("\t");
  return { ch: /^ch(\d+)/.exec(tags!)![1], level: /level::(L\d)/.exec(tags!)?.[1], q, a, f };
});

const PICKER = `<label>Level <select id="level"><option value="">All</option><option>L3</option><option>L4</option><option>L5</option><option>L6</option></select></label> <label>Chapter <input id="ch" size="3" inputmode="numeric" placeholder="any"></label> <button id="go">Shuffle</button><p id="count" aria-live="polite"></p>`;
const SHARED = `const $=(id)=>document.getElementById(id);let seed=1;const rand=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
function pool(all){const lv=$("level").value,ch=$("ch").value.padStart(2,"0");const p=all.filter(x=>(!lv||x.level===lv)&&($("ch").value===""||x.ch===ch));for(let i=p.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[p[i],p[j]]=[p[j],p[i]]}return p}
function el(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e}`;

writeFileSync(join(OUT, "quiz.html"), page("Quiz", "quiz.html", `<h1>Quiz</h1>${PICKER}<div id="q"></div>
<script>const QUIZ=${JSON.stringify(quiz)};${SHARED}
let list=[],i=0,right=0;function show(){const box=$("q");box.replaceChildren();if(i>=list.length){box.append(el("p",list.length?"Done: "+right+" of "+list.length+" right.":"No questions match."));return}
const x=list[i],card=el("div");card.className="card";card.append(el("p","Chapter "+x.ch+" · "+x.level+" · question "+(i+1)+" of "+list.length),el("h2",x.prompt));
const why=el("p");why.setAttribute("aria-live","polite");x.options.forEach((o,k)=>{const b=el("button",String.fromCharCode(65+k)+". "+o);b.onclick=()=>{if(why.textContent)return;if(k===x.answer)right++;why.textContent=(k===x.answer?"Right. ":"Not quite: "+String.fromCharCode(65+x.answer)+". ")+x.why;const n=el("button","Next");n.onclick=()=>{i++;show()};card.append(n);n.focus()};card.append(b,el("br"))});card.append(why);box.append(card)}
$("go").onclick=()=>{seed=Date.now()%2147483648;list=pool(QUIZ).slice(0,10);i=0;right=0;$("count").textContent=list.length+" questions";show()};list=pool(QUIZ).slice(0,10);show();</script>`));

writeFileSync(join(OUT, "flashcards.html"), page("Flashcards", "flashcards.html", `<h1>Flashcards</h1>${PICKER}<div id="c"></div><p>Or import <a href="https://github.com/AnimeshPandey/frontend-design-mastery/blob/main/flashcards/frontend-design-mastery.anki.txt">the Anki file</a>.</p>
<script>const CARDS=${JSON.stringify(cards)};${SHARED}
let list=[],i=0;function show(){const box=$("c");box.replaceChildren();if(!list.length){box.append(el("p","No cards match."));return}const x=list[i%list.length],card=el("div");card.className="card";
card.append(el("p","Chapter "+x.ch+" · "+x.level+" · card "+(i%list.length+1)+" of "+list.length),el("h2",x.q));const back=el("div");back.hidden=true;back.append(el("p",x.a),el("p","Follow-up: "+x.f));
const flip=el("button","Show answer");flip.onclick=()=>{back.hidden=!back.hidden;flip.textContent=back.hidden?"Show answer":"Hide answer"};const next=el("button","Next card");next.onclick=()=>{i++;show();$("c").querySelector("button").focus()};card.append(flip,next,back);box.append(card)}
$("go").onclick=()=>{seed=Date.now()%2147483648;list=pool(CARDS);i=0;$("count").textContent=list.length+" cards";show()};list=pool(CARDS);show();</script>`));

const broken: string[] = [];
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : f.endsWith(".html") ? [join(d, f)] : []));
for (const f of walk(OUT)) {
  for (const m of readFileSync(f, "utf8").matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) {
    if (/^[a-z]+:/i.test(m[1]!)) continue;
    if (!existsSync(join(dirname(f), m[1]!))) broken.push(`${relative(OUT, f)} → ${m[1]}`);
  }
}
if (broken.length) {
  console.error(`${broken.length} broken internal links:\n${broken.slice(0, 20).join("\n")}`);
  process.exit(1);
}
console.log(`Built _site: ${files.length} pages, quiz (${quiz.length}), flashcards (${cards.length}); every internal link resolves.`);
