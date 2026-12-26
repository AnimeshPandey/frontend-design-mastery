import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { basename, dirname, join, posix } from "node:path";
import { chromium } from "@playwright/test";
import { marked, type Tokens } from "marked";
import { listChapters, ROOT } from "./paths.js";

const { version } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { version: string };
const DIST = join(ROOT, "dist");
const OUT = join(DIST, "epub");
const OPS = join(OUT, "OEBPS");
const FILE = join(DIST, `frontend-design-mastery-${version}.epub`);
const REPO = "https://github.com/AnimeshPandey/frontend-design-mastery";
const FREE = "https://frontendcasebook.com/book/";
const COVER = join(ROOT, "assets/ebook-cover.jpg");
const TITLE = "Frontend Design Mastery";
const SUBTITLE = "Runnable frontend system design in TypeScript";
const BOOK_ID = "urn:uuid:8f0d6c4e-3b0a-4f53-9d1e-5d6a0c7b2e41";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Kindle and epubcheck reject ids that are not XML names, such as "1-the-idea".
const xmlId = (s: string) => (/^[\p{L}_]/u.test(s) ? s : `h-${s}`);
const titleOf = (md: string) => /^# (.+)$/m.exec(md)?.[1] ?? "";

const chapters = listChapters();
const partNums = [...new Set(chapters.map((c) => c.part))];
const nn = (n: number) => String(n).padStart(2, "0");
const pages: { md: string; file: string }[] = [];
for (const p of partNums) {
  pages.push({ md: `chapters/part-${nn(p)}/README.md`, file: `part-${nn(p)}.xhtml` });
  for (const c of chapters.filter((c) => c.part === p)) pages.push({ md: `${c.rel}/README.md`, file: `${c.name}.xhtml` });
}
pages.push({ md: "docs/GLOSSARY.md", file: "glossary.xhtml" });
const fileOf = new Map(pages.map((p) => [p.md, p.file]));

function rewrite(href: string, from: string): string {
  if (/^([a-z]+:|\/\/)/i.test(href)) return href;
  const [path, hash] = href.split("#") as [string, string?];
  if (!path) return `#${xmlId(hash ?? "")}`;
  const target = posix.normalize(posix.join(posix.dirname(from), path)).replace(/\/$/, "");
  const page = fileOf.get(target.endsWith(".md") ? target : `${target}/README.md`);
  if (page) return page + (hash ? `#${xmlId(hash)}` : "");
  if (target.endsWith("/diagram.svg")) return `img/${basename(dirname(target))}.png`;
  return `${REPO}/blob/main/${target}${hash ? `#${hash}` : ""}`;
}

const seen = new Map<string, number>();
marked.use({
  renderer: {
    heading({ tokens, depth }) {
      const html = this.parser.parseInline(tokens);
      const base = html.replace(/<[^>]+>|&[a-z0-9#]+;/gi, "").toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return `<h${depth} id="${xmlId(n ? `${base}-${n}` : base)}">${html}</h${depth}>\n`;
    },
    // Comments go; any other raw HTML is shown as text so every page stays well-formed XHTML.
    html({ text }) {
      return text.trim().startsWith("<!--") ? "" : esc(text);
    },
  },
});

const xhtml = (title: string, body: string, extra = "") =>
  `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"${extra}>
<head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="book.css"/></head>
<body>
${body.replace(/<(br|hr|img|input|col|wbr)\b([^>]*?)\s*\/?>/g, "<$1$2/>")}
</body>
</html>
`;

const CSS = `body{font-family:serif;line-height:1.45;margin:0 .5em}
h1,h2,h3,h4{font-family:sans-serif;line-height:1.2;page-break-after:avoid}
h1{font-size:1.6em;margin:0 0 .8em}h2{font-size:1.25em;margin:1.4em 0 .5em}
pre{font-family:monospace;font-size:.75em;white-space:pre-wrap;word-wrap:break-word;background:#f3f3f3;padding:.5em;border:1px solid #ccc}
code{font-family:monospace;font-size:.9em}pre code{font-size:1em}
table{border-collapse:collapse;margin:.8em 0;font-size:.85em}th,td{border:1px solid #999;padding:.2em .4em;vertical-align:top;text-align:left}
blockquote{margin:.8em 0 .8em 1em;font-style:italic}img{max-width:100%}
.title{text-align:center;margin-top:20%}.title h1{font-size:2.2em}.small{font-size:.85em}
nav ol{list-style-type:none;padding-left:1em}
`;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OPS, "img"), { recursive: true });
mkdirSync(join(OUT, "META-INF"), { recursive: true });
writeFileSync(join(OUT, "mimetype"), "application/epub+zip");
writeFileSync(
  join(OUT, "META-INF/container.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>
`,
);
writeFileSync(join(OPS, "book.css"), CSS);
copyFileSync(COVER, join(OPS, "cover.jpg"));
// Kindle takes at most 25 SVGs and no SVG text, so the diagrams ship as 1200 px PNGs.
const browser = await chromium.launch();
const shot = await browser.newPage({ deviceScaleFactor: 1.5 });
for (const c of chapters) {
  const svg = readFileSync(join(c.dir, "diagram.svg"), "utf8");
  const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(svg) ?? [];
  await shot.setViewportSize({ width: Number(w), height: Number(h) });
  await shot.setContent(`<style>body{margin:0;background:#fff}svg{display:block}</style>${svg}`);
  await shot.screenshot({ path: join(OPS, "img", `${c.name}.png`) });
}
await browser.close();

const titles = new Map<string, string>();
for (const { md, file } of pages) {
  const src = readFileSync(join(ROOT, md), "utf8");
  seen.clear();
  const body = marked.parse(src, {
    async: false,
    gfm: true,
    walkTokens: (t) => {
      if (t.type === "link" || t.type === "image") (t as Tokens.Link).href = rewrite((t as Tokens.Link).href, md);
    },
  });
  titles.set(file, titleOf(src));
  writeFileSync(join(OPS, file), xhtml(titleOf(src), body));
}

const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
const year = new Date().getUTCFullYear();
writeFileSync(
  join(OPS, "title.xhtml"),
  xhtml(
    TITLE,
    `<div class="title"><h1>${TITLE}</h1><p>${SUBTITLE}</p><p>Animesh Pandey</p></div>
<p class="small">${chapters.length} chapters in ${partNums.length} parts. Each chapter has a model in TypeScript, a demo that prints the numbers behind a trade-off, tests and two challenges. The code is at <a href="${REPO}">${REPO}</a>: clone it, run <code>npm install</code>, then <code>npm run demo -- 01</code> for chapter 01.</p>`,
  ),
);
writeFileSync(
  join(OPS, "copyright.xhtml"),
  xhtml(
    "Copyright",
    `<h1>Copyright</h1>
<p>Copyright (c) ${year} Animesh Pandey. Version ${esc(version)}, built from commit ${commit}.</p>
<p>The whole book is free to read online at <a href="${FREE}">${FREE}</a>, with its demos drawn as charts. This edition is the same text, made for e-readers.</p>
<p>The text and code are released under the MIT License:</p>
${readFileSync(join(ROOT, "LICENSE"), "utf8").trim().split(/\n\s*\n/).slice(1).map((p) => `<p class="small">${esc(p.replace(/\s+/g, " "))}</p>`).join("\n")}`,
  ),
);

const toc = partNums
  .map((p) => {
    const part = `part-${nn(p)}.xhtml`;
    const items = chapters.filter((c) => c.part === p).map((c) => `<li><a href="${c.name}.xhtml">${esc(titles.get(`${c.name}.xhtml`)!)}</a></li>`);
    return `<li><a href="${part}">${esc(titles.get(part)!)}</a><ol>${items.join("")}</ol></li>`;
  })
  .join("\n");
writeFileSync(
  join(OPS, "nav.xhtml"),
  xhtml(
    "Contents",
    `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>
${toc}
<li><a href="glossary.xhtml">Glossary</a></li>
</ol></nav>
<nav epub:type="landmarks" hidden=""><ol><li><a epub:type="toc" href="nav.xhtml">Contents</a></li><li><a epub:type="bodymatter" href="${pages[0]!.file}">${esc(titles.get(pages[0]!.file)!)}</a></li></ol></nav>`,
  ),
);

let order = 0;
const point = (label: string, src: string, children = "") => `<navPoint id="n${++order}" playOrder="${order}"><navLabel><text>${esc(label)}</text></navLabel><content src="${src}"/>${children}</navPoint>`;
const ncxPoints = partNums.map((p) => {
  const part = `part-${nn(p)}.xhtml`;
  const head = point(titles.get(part)!, part);
  const kids = chapters.filter((c) => c.part === p).map((c) => point(titles.get(`${c.name}.xhtml`)!, `${c.name}.xhtml`)).join("");
  return head.replace(/<\/navPoint>$/, `${kids}</navPoint>`);
});
writeFileSync(
  join(OPS, "toc.ncx"),
  `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="en">
<head><meta name="dtb:uid" content="${BOOK_ID}"/><meta name="dtb:depth" content="2"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head>
<docTitle><text>${TITLE}</text></docTitle>
<navMap>
${ncxPoints.join("\n")}
${point("Glossary", "glossary.xhtml")}
</navMap>
</ncx>
`,
);

const spine = ["title.xhtml", "copyright.xhtml", "nav.xhtml", ...pages.map((p) => p.file)];
const idOf = (f: string) => `x-${f.replace(/\W/g, "-")}`;
const images = readdirSync(join(OPS, "img")).map((f) => `<item id="${idOf(f)}" href="img/${f}" media-type="image/png"/>`);
const modified = new Date().toISOString().replace(/\.\d+Z$/, "Z");
writeFileSync(
  join(OPS, "content.opf"),
  `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">${BOOK_ID}</dc:identifier>
<dc:title>${TITLE}</dc:title>
<dc:creator>Animesh Pandey</dc:creator>
<dc:language>en</dc:language>
<dc:rights>MIT License</dc:rights>
<dc:description>${esc(`${SUBTITLE}. ${chapters.length} chapters in ${partNums.length} parts.`)}</dc:description>
<meta property="dcterms:modified">${modified}</meta>
<meta name="cover" content="cover"/>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="cover" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>
<item id="css" href="book.css" media-type="text/css"/>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
${spine.filter((f) => f !== "nav.xhtml").map((f) => `<item id="${idOf(f)}" href="${f}" media-type="application/xhtml+xml"/>`).join("\n")}
${images.join("\n")}
</manifest>
<spine toc="ncx">
${spine.map((f) => `<itemref idref="${f === "nav.xhtml" ? "nav" : idOf(f)}"/>`).join("\n")}
</spine>
</package>
`,
);

const broken: string[] = [];
for (const f of spine) {
  const html = readFileSync(join(OPS, f), "utf8");
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const [path, hash] = m[1]!.split("#") as [string, string?];
    if (/^[a-z]+:/i.test(path)) continue;
    const target = path || f;
    if (!existsSync(join(OPS, target))) broken.push(`${f} → ${m[1]}`);
    else if (hash && target.endsWith(".xhtml") && !readFileSync(join(OPS, target), "utf8").includes(`id="${hash}"`)) broken.push(`${f} → ${m[1]}`);
  }
}
const xmllint = spawnSync("xmllint", ["--noout", ...spine.map((f) => join(OPS, f)), join(OPS, "content.opf"), join(OPS, "toc.ncx")], { encoding: "utf8" });
if (!xmllint.error && xmllint.status !== 0) broken.push(`xmllint:\n${xmllint.stderr.split("\n").slice(0, 20).join("\n")}`);
if (broken.length) {
  console.error(`${broken.length} problems:\n${broken.slice(0, 30).join("\n")}`);
  process.exit(1);
}

rmSync(FILE, { force: true });
execFileSync("zip", ["-X0q", FILE, "mimetype"], { cwd: OUT });
execFileSync("zip", ["-Xr9Dq", FILE, "META-INF", "OEBPS"], { cwd: OUT });
console.log(`Wrote ${posix.relative(ROOT, FILE)}: ${spine.length} pages, ${chapters.length} diagrams as PNG; every internal link and anchor resolves${xmllint.error ? " (xmllint not found, XML not checked)" : ", every page is well-formed XML"}.`);
