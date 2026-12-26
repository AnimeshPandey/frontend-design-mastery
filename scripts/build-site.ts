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
const HOME = "https://anmshpndy.com/frontend-design-mastery/";
const BOOK_PAGES: Record<string, string> = { "interviews/index.html": "rounds/", "quiz.html": "quiz/", "flashcards.html": "cards/" };

const DOC_PAGES: Record<string, string> = { "STUDY_PLAN.html": "plan/", "CHEATSHEET.html": "cheatsheet/", "labs/index.html": "labs/", "architecture-kit/index.html": "kit/", "designs/index.html": "designs/", "chapters/index.html": "", "checks/index.html": "checks/" };

// frontendcasebook.com/book/ is the main copy; a page with no copy there is its own canonical.
function canonicalHref(at: string): string {
  const m = /^(interviews\/)?(\d{2,3}-[^/]+?)(?:\/index)?\.html$/.exec(at);
  const part = /^(part-\d{2})\/index\.html$/.exec(at)?.[1];
  const kit = /^architecture-kit\/(?:worked-adrs\/)?([a-z0-9-]+)\.html$/.exec(at)?.[1];
  const design = /^designs\/(\d{2}-[a-z0-9-]+)\/index\.html$/.exec(at)?.[1];
  const path = BOOK_PAGES[at] ?? DOC_PAGES[at] ?? (part ? `${part}/` : kit ? `kit/${kit}/` : design ? `designs/${design}/` : m && `${m[1] ? "rounds/" : ""}${m[2]}/`);
  return path == null ? HOME + at.replace(/(^|\/)index\.html$/, "$1") : BOOK + path;
}
const canonical = (at: string) => `<link rel="canonical" href="${canonicalHref(at)}">`;

const siteOf = (p: string) => p.replace(/^chapters\/part-\d{2}\/(?=\d{2,3}-)/, "").replace(/^chapters\/(?=part-\d{2}\/)/, "").replace(/^docs\//, "");
const pageOf = (md: string) => siteOf(md).replace(/(^|\/)README\.md$/, "$1index.md").replace(/\.md$/, ".html");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const repoOnly = (md: string) => (!md.includes("/") && md !== "README.md") || md.startsWith("assets/");
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

function describe(src: string): string {
  const p = marked.lexer(src).find((t) => t.type === "paragraph") as Tokens.Paragraph | undefined;
  const text = (p ? (marked.parseInline(p.text, { async: false }) as string) : "").replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ENTITIES[e]!).replace(/\s+/g, " ").trim();
  return text.length <= 160 ? text : `${text.slice(0, text.lastIndexOf(" ", 158)).replace(/[\s,;:(]+$/, "")}…`;
}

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
img{max-width:100%}:not(pre)>code{overflow-wrap:anywhere}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:1rem;color:#555}
button{font:inherit;padding:.4rem .8rem;margin:.2rem .4rem .2rem 0}.card{border:1px solid #ddd;border-radius:6px;padding:1rem;margin:1rem 0}
footer{border-top:1px solid #ddd;margin-top:2rem;padding:1rem 0;font-size:.9em}.parts li{margin:.35rem 0}.nw{white-space:nowrap}
@media (prefers-color-scheme:dark){body{background:#111;color:#e6e6e6}a{color:#8ab4f8}pre{background:#1e1e1e}th,td,nav,.card,footer{border-color:#333}}`;

const FOOTER = `<footer><a href="https://anmshpndy.com/">Animesh Pandey</a> · <a href="https://frontendcasebook.com/">The Frontend Casebook</a> · <a href="${HOME}">The design book</a> · <a href="https://github.com/AnimeshPandey/frontend-design-mastery">Code (GitHub)</a></footer>`;

function page(title: string, at: string, body: string, head = canonical(at)): string {
  const up = posix.relative(posix.dirname(at), ".") || ".";
  const nav = NAV.map(([href, label]) => `<a href="${up}/${href}">${label}</a>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title.startsWith("Frontend Design Mastery") ? title : `${title} · Frontend Design Mastery`)}</title>${head}<style>${CSS}</style></head><body><nav aria-label="Site">${nav}</nav><main>${body}</main>${FOOTER}</body></html>\n`;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(ROOT, "assets"), join(OUT, "assets"), { recursive: true });
cpSync(join(ROOT, "llms.txt"), join(OUT, "llms.txt"));
for (const c of listChapters()) cpSync(join(c.dir, "diagram.svg"), join(OUT, "assets", `${c.name}.svg`));

// Same ids GitHub gives headings, so README anchors work on the site too.
const seen = new Map<string, number>();
marked.use({
  renderer: {
    heading({ tokens, depth }) {
      const html = this.parser.parseInline(tokens);
      const base = html.replace(/<[^>]+>|&[a-z0-9#]+;/gi, "").toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return `<h${depth} id="${n ? `${base}-${n}` : base}">${html}</h${depth}>\n`;
    },
  },
});

const files = markdownFiles(ROOT);
const indexable: string[] = [];
for (const md of files) {
  const src = readFileSync(join(ROOT, md), "utf8");
  seen.clear();
  const html = marked.parse(src, {
    async: false,
    gfm: true,
    walkTokens: (t) => {
      if (t.type === "link" || t.type === "image") (t as Tokens.Link).href = rewrite((t as Tokens.Link).href, md);
    },
  });
  const out = join(OUT, pageOf(md));
  mkdirSync(dirname(out), { recursive: true });
  const href = canonicalHref(pageOf(md));
  let head = canonical(pageOf(md));
  if (href.startsWith(HOME) && pageOf(md) !== "index.html") {
    head += `<meta name="description" content="${esc(describe(src))}">`;
    if (repoOnly(md)) head += `<meta name="robots" content="noindex">`;
    else indexable.push(href);
  }
  writeFileSync(out, page(/^# (.+)$/m.exec(src)?.[1] ?? md, pageOf(md), html, head));
}
writeFileSync(join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[HOME, ...indexable.sort()].map((u) => `  <url><loc>${esc(u)}</loc></url>`).join("\n")}\n</urlset>\n`);

const levels = Object.fromEntries(
  listChapters().map((c) => [c.num, /^> Level: (L[3-6])/m.exec(readFileSync(join(c.dir, "README.md"), "utf8"))?.[1] ?? "L3"]),
);
const quiz = QUESTIONS.map(([ch, prompt, options, answer, why]) => ({ ch, level: levels[ch], prompt, options, answer, why }));
const cards = readFileSync(join(ROOT, "flashcards/frontend-design-mastery.tsv"), "utf8").trim().split(/\r?\n/).slice(1).map((l) => {
  const [q, a, f, tags] = l.split("\t");
  return { ch: /^ch(\d+)/.exec(tags!)![1], level: /level::(L\d)/.exec(tags!)?.[1], q, a, f };
});

// A card that mentions </script> must not close the tag.
const embed = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
const PICKER = `<label>Level <select id="level"><option value="">All</option><option>L3</option><option>L4</option><option>L5</option><option>L6</option></select></label> <label>Chapter <input id="ch" size="3" inputmode="numeric" placeholder="any"></label> <button id="go">Shuffle</button><p id="count" aria-live="polite"></p>`;
const SHARED = `const $=(id)=>document.getElementById(id);let seed=1;const rand=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
function pool(all){const lv=$("level").value,ch=$("ch").value.padStart(2,"0");const p=all.filter(x=>(!lv||x.level===lv)&&($("ch").value===""||x.ch===ch));for(let i=p.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[p[i],p[j]]=[p[j],p[i]]}return p}
function el(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e}`;

writeFileSync(join(OUT, "quiz.html"), page("Quiz", "quiz.html", `<h1>Quiz</h1>${PICKER}<div id="q"></div>
<script>const QUIZ=${embed(quiz)};${SHARED}
let list=[],i=0,right=0;function show(){const box=$("q");box.replaceChildren();if(i>=list.length){box.append(el("p",list.length?"Done: "+right+" of "+list.length+" right.":"No questions match."));return}
const x=list[i],card=el("div");card.className="card";card.append(el("p","Chapter "+x.ch+" · "+x.level+" · question "+(i+1)+" of "+list.length),el("h2",x.prompt));
const why=el("p");why.setAttribute("aria-live","polite");x.options.forEach((o,k)=>{const b=el("button",String.fromCharCode(65+k)+". "+o);b.onclick=()=>{if(why.textContent)return;if(k===x.answer)right++;why.textContent=(k===x.answer?"Right. ":"Not quite: "+String.fromCharCode(65+x.answer)+". ")+x.why;const n=el("button","Next");n.onclick=()=>{i++;show()};card.append(n);n.focus()};card.append(b,el("br"))});card.append(why);box.append(card)}
$("go").onclick=()=>{seed=Date.now()%2147483648;list=pool(QUIZ).slice(0,10);i=0;right=0;$("count").textContent=list.length+" questions";show()};list=pool(QUIZ).slice(0,10);show();</script>`));

writeFileSync(join(OUT, "flashcards.html"), page("Flashcards", "flashcards.html", `<h1>Flashcards</h1>${PICKER}<div id="c"></div><p>Or import <a href="https://github.com/AnimeshPandey/frontend-design-mastery/blob/main/flashcards/frontend-design-mastery.anki.txt">the Anki file</a>.</p>
<script>const CARDS=${embed(cards)};${SHARED}
let list=[],i=0;function show(){const box=$("c");box.replaceChildren();if(!list.length){box.append(el("p","No cards match."));return}const x=list[i%list.length],card=el("div");card.className="card";
card.append(el("p","Chapter "+x.ch+" · "+x.level+" · card "+(i%list.length+1)+" of "+list.length),el("h2",x.q));const back=el("div");back.hidden=true;back.append(el("p",x.a),el("p","Follow-up: "+x.f));
const flip=el("button","Show answer");flip.onclick=()=>{back.hidden=!back.hidden;flip.textContent=back.hidden?"Show answer":"Hide answer"};const next=el("button","Next card");next.onclick=()=>{i++;show();$("c").querySelector("button").focus()};card.append(flip,next,back);box.append(card)}
$("go").onclick=()=>{seed=Date.now()%2147483648;list=pool(CARDS);i=0;$("count").textContent=list.length+" cards";show()};list=pool(CARDS);show();</script>`));

const parts = [...readFileSync(join(ROOT, "chapters/README.md"), "utf8").matchAll(/^\| \[(\d+)\]\(part-\d+\/\) \| \[([^\]]+)\]\(part-\d+\/\) \| ([\d-]+) \| (\d+) \|$/gm)];
const nn = (n: string) => n.padStart(2, "0");
const count = (dir: string) => readdirSync(join(ROOT, dir)).filter((f) => /^\d{2}-/.test(f)).length;
const chapters = listChapters().length;
const blurb = `${chapters} runnable chapters on frontend system design, in TypeScript: each demo prints the numbers behind a trade-off, with tests, two challenges and a diagram. For engineers preparing for senior, staff and principal frontend interviews, and for teams making architecture decisions.`;
const ld = { "@context": "https://schema.org", "@type": "Book", "@id": `${HOME}#book`, name: "Frontend Design Mastery", url: HOME, description: blurb, inLanguage: "en", isAccessibleForFree: true, license: "https://opensource.org/licenses/MIT", author: { "@id": "https://anmshpndy.com/#person" }, sameAs: ["https://github.com/AnimeshPandey/frontend-design-mastery", BOOK], workExample: { "@type": "Book", url: BOOK, name: "Frontend Design Mastery, with charts, on The Frontend Casebook" } };
const landing = `<h1>Frontend Design Mastery</h1>
<p>${esc(blurb)}</p>
<p><a href="${BOOK}"><strong>Read it with charts on the Casebook</strong></a> · <a href="https://github.com/AnimeshPandey/frontend-design-mastery">Code on GitHub</a> (MIT) · <a href="START_HERE.html">Start here</a></p>
<h2>What is in it</h2>
<ul>
<li>${chapters} chapters in ${parts.length} parts, from the event loop to agent interfaces and security architecture</li>
<li>${count("interviews")} mock interview rounds and ${count("designs")} worked designs (<a href="${BOOK}rounds/">rounds</a>, <a href="${BOOK}designs/">designs</a>)</li>
<li>An architecture kit of templates and worked decision records (<a href="${BOOK}kit/">kit</a>)</li>
<li>A <a href="STUDY_PLAN.html">study plan</a>, a <a href="CHEATSHEET.html">cheat sheet</a>, a <a href="quiz.html">quiz</a> of ${QUESTIONS.length} questions and <a href="flashcards.html">${cards.length} flashcards</a></li>
<li>Browser labs that check the book's browser claims in Chromium, Firefox and WebKit</li>
</ul>
<h2>The ${parts.length} parts</h2>
<ul class="parts">
${parts.map(([, n, name, range]) => `<li><strong>${n}. ${esc(name!)}</strong> (<span class="nw">chapters ${range}</span>): <a href="${BOOK}part-${nn(n!)}/">with charts</a> · <a href="part-${nn(n!)}/index.html">plain version</a></li>`).join("\n")}
</ul>`;
const short = `${chapters} runnable chapters on frontend system design in TypeScript: demos that print the numbers behind each trade-off, with tests and interview mocks.`;
const og = `<meta property="og:type" content="book"><meta property="og:title" content="Frontend Design Mastery"><meta property="og:description" content="${esc(short)}"><meta property="og:url" content="${HOME}"><meta property="og:image" content="https://frontendcasebook.com/brand/pages/book-og.png"><meta name="twitter:card" content="summary_large_image">`;
writeFileSync(join(OUT, "index.html"), page("Frontend Design Mastery: runnable frontend system design in TypeScript", "index.html", landing, `<link rel="canonical" href="${HOME}"><meta name="description" content="${esc(short)}">${og}<script type="application/ld+json">${JSON.stringify(ld)}</script>`));

const broken: string[] = [];
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : f.endsWith(".html") ? [join(d, f)] : []));
for (const f of walk(OUT)) {
  const html = readFileSync(f, "utf8");
  if ((html.match(/<link rel="canonical"/g) ?? []).length !== 1) broken.push(`${relative(OUT, f)} → needs exactly one canonical`);
  const desc = /<meta name="description" content="([^"]*)">/.exec(html)?.[1];
  if (html.includes(`<link rel="canonical" href="${HOME}`) && !(desc && desc.replace(/&[a-z0-9#]+;/g, "x").length <= 160)) broken.push(`${relative(OUT, f)} → its own canonical needs a description of 160 characters or fewer`);
  for (const m of html.matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) {
    if (/^[a-z]+:/i.test(m[1]!)) continue;
    if (!existsSync(join(dirname(f), m[1]!))) broken.push(`${relative(OUT, f)} → ${m[1]}`);
  }
}
if (broken.length) {
  console.error(`${broken.length} broken links or canonicals:\n${broken.slice(0, 20).join("\n")}`);
  process.exit(1);
}
console.log(`Built _site: ${files.length} pages, quiz (${quiz.length}), flashcards (${cards.length}); every internal link resolves.`);
