import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chapterOf, checkableFragment, hasAnchor, outcome, samePage, type Status } from "./link-rules.js";

const ROOT = resolve(import.meta.dirname, "..");
const UA = "frontend-design-mastery link check (+https://github.com/AnimeshPandey/frontend-design-mastery)";
// Refuse automated requests whatever the page; these links are checked by hand.
const SKIP_HOSTS = new Set<string>([]);
// Build their anchors in the browser, so the served HTML has no ids to find.
const SCRIPT_ANCHORS = new Set<string>(["github.com", "docs.angularjs.org", "echarts.apache.org"]);

function markdownFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    // docs/checks records what a source said on the day it was checked.
    if (e.name.startsWith(".") || ["node_modules", "_site"].includes(e.name) || relative(ROOT, p) === join("docs", "checks")) return [];
    return e.isDirectory() ? markdownFiles(p) : e.name.endsWith(".md") ? [p] : [];
  });
}

const where = new Map<string, Set<string>>();
for (const f of markdownFiles(ROOT)) {
  for (const m of readFileSync(f, "utf8").matchAll(/\]\((https?:\/\/[^)\s]+)\)|<(https?:\/\/[^>\s]+)>/g)) {
    const url = m[1] ?? m[2]!;
    if (!where.has(url)) where.set(url, new Set());
    where.get(url)!.add(relative(ROOT, f).split("\\").join("/"));
  }
}

const split = (url: string): [string, string] => {
  const i = url.indexOf("#");
  return i < 0 ? [url, ""] : [url.slice(0, i), url.slice(i + 1)];
};
const hostOf = (url: string) => new URL(url).hostname;

const fragments = new Map<string, Set<string>>();
for (const url of where.keys()) {
  const [base, frag] = split(url);
  if (!fragments.has(base)) fragments.set(base, new Set());
  if (checkableFragment(frag)) fragments.get(base)!.add(frag);
}

type Page = { status: Status; final?: string; html?: string };

async function load(url: string, wantHtml: boolean): Promise<Page> {
  let page: Page = { status: "network error" };
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(5_000 * attempt);
    try {
      const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(30_000), headers: { "user-agent": UA, accept: "text/html,*/*;q=0.8" } });
      const html = wantHtml && res.ok && /html/.test(res.headers.get("content-type") ?? "") ? await res.text() : undefined;
      if (html === undefined) await res.body?.cancel();
      page = { status: res.status, final: res.url, html };
    } catch (e) {
      const err = e as Error & { cause?: { code?: string } };
      page = { status: err.name === "TimeoutError" ? "timeout" : err.cause?.code === "ENOTFOUND" ? "host not found" : "network error" };
    }
    if (typeof page.status === "number" && outcome(page.status) !== "retry") break;
  }
  return page;
}

const queue = [...fragments.keys()].filter((u) => !SKIP_HOSTS.has(hostOf(u)));
const busy = new Map<string, number>();
const pages = new Map<string, Page>();
async function worker() {
  while (queue.length) {
    const i = queue.findIndex((u) => (busy.get(hostOf(u)) ?? 0) < 2);
    if (i < 0) {
      await sleep(100);
      continue;
    }
    const url = queue.splice(i, 1)[0]!;
    const host = hostOf(url);
    busy.set(host, (busy.get(host) ?? 0) + 1);
    pages.set(url, await load(url, fragments.get(url)!.size > 0 && !SCRIPT_ANCHORS.has(host)));
    busy.set(host, busy.get(host)! - 1);
  }
}
await Promise.all(Array.from({ length: 12 }, worker));

type Finding = { url: string; problem: string };
const problems: Finding[] = [];
const unverified: Finding[] = [];
let skipped = 0;
for (const url of [...where.keys()].sort()) {
  const [base, frag] = split(url);
  if (SKIP_HOSTS.has(hostOf(base))) {
    skipped++;
    continue;
  }
  const page = pages.get(base)!;
  const o = outcome(page.status);
  if (o === "broken") problems.push({ url, problem: String(page.status) });
  else if (o !== "ok") unverified.push({ url, problem: String(page.status) });
  else if (!samePage(base, page.final!)) problems.push({ url, problem: `moves to ${page.final}` });
  else if (page.html && checkableFragment(frag) && !hasAnchor(page.html, frag)) problems.push({ url, problem: `no \`#${frag}\` on the page` });
}

const label = (file: string) => {
  const n = chapterOf(file);
  return n ? `Chapter ${readFileSync(join(ROOT, file), "utf8").match(/^# (.*)$/m)![1]}` : `\`${file}\``;
};
const order = (file: string) => (chapterOf(file) ? `0${chapterOf(file)!.padStart(3, "0")}` : `1${file}`);
const byFile = new Map<string, string[]>();
for (const f of problems) for (const file of where.get(f.url)!) byFile.set(file, [...(byFile.get(file) ?? []), `| ${f.url} | ${f.problem} |`]);
const ok = where.size - problems.length - unverified.length - skipped;
const report = [
  `Checked ${where.size} links on ${pages.size} pages on ${new Date().toISOString().slice(0, 10)}: ${ok} OK, ${problems.length} need fixing, ${unverified.length} could not be verified, ${skipped} on hosts that refuse automated requests.`,
  ...[...byFile.keys()].sort((a, b) => order(a).localeCompare(order(b))).flatMap((file) => ["", `### ${label(file)}`, "", "| Link | Problem |", "|---|---|", ...byFile.get(file)!]),
  ...(unverified.length
    ? ["", `<details><summary>Could not verify ${unverified.length} (refused, rate-limited or timed out after three tries)</summary>`, "", "| Link | Status | Found in |", "|---|---|---|", ...unverified.map((f) => `| ${f.url} | ${f.problem} | ${[...where.get(f.url)!].join(", ")} |`), "", "</details>"]
    : []),
].join("\n");

writeFileSync(join(ROOT, "link-report.md"), report + "\n");
console.log(report);
process.exitCode = problems.length ? 1 : 0;
