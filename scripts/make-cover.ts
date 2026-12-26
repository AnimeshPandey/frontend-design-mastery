import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { listChapters } from "./paths.js";

const chapters = listChapters();
const parts = new Set(chapters.map((c) => c.part)).size;
const box = (label: string, color: string) => `<div class="box" style="border-color:${color};color:${color}">${label}</div>`;
const arrow = `<div class="arrow">&rarr;</div>`;

const html = `<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
body{width:1600px;height:2560px;background:#0B0D10;color:#ECE8E1;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;padding:200px 150px 170px;display:flex;flex-direction:column}
.kicker{font:600 52px/1 ui-monospace,Menlo,monospace;color:#3DD6C3;letter-spacing:4px}
h1{font-size:230px;line-height:.95;font-weight:800;letter-spacing:-6px;margin-top:70px}
.sub{font-size:76px;line-height:1.2;color:#8B919B;margin-top:80px;max-width:1200px}
.flow{display:flex;align-items:center;gap:36px;margin-top:auto}
.box{flex:1;height:240px;border:6px solid;border-radius:28px;background:#12151A;display:flex;align-items:center;justify-content:center;font:600 54px/1.1 ui-monospace,Menlo,monospace;text-align:center}
.arrow{font-size:90px;color:#8B919B}
.foot{display:flex;flex-direction:column;gap:36px;white-space:nowrap;margin-top:150px;border-top:4px solid #262B33;padding-top:60px}
.author{font-size:88px;font-weight:700}
.count{font:600 46px/1 ui-monospace,Menlo,monospace;color:#FFB224}
</style>
<div class="kicker">RUN THE TRADE-OFFS</div>
<h1>Frontend<br>Design<br>Mastery</h1>
<p class="sub">Runnable frontend system design in TypeScript</p>
<div class="flow">${box("model", "#3DD6C3")}${arrow}${box("demo", "#FFB224")}${arrow}${box("numbers", "#FF5A4E")}</div>
<div class="foot"><span class="author">Animesh Pandey</span><span class="count">${chapters.length} chapters · ${parts} parts</span></div>`;

const out = resolve(import.meta.dirname, "../assets/ebook-cover.jpg");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 2560 } });
await page.setContent(html);
await page.screenshot({ path: out, type: "jpeg", quality: 92 });
await browser.close();
console.log("Wrote assets/ebook-cover.jpg (1600 x 2560)");
