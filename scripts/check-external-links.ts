import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const UNVERIFIABLE = new Set([401, 403, 429]);

function markdownFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith(".") || e.name === "node_modules") return [];
    const p = join(dir, e.name);
    return e.isDirectory() ? markdownFiles(p) : e.name.endsWith(".md") ? [p] : [];
  });
}

const where = new Map<string, Set<string>>();
for (const f of markdownFiles(ROOT)) {
  for (const m of readFileSync(f, "utf8").matchAll(/\]\((https?:\/\/[^)\s]+)\)|<(https?:\/\/[^>\s]+)>/g)) {
    const url = m[1] ?? m[2]!;
    if (!where.has(url)) where.set(url, new Set());
    where.get(url)!.add(relative(ROOT, f));
  }
}

async function status(url: string): Promise<number | string> {
  for (const method of ["HEAD", "GET"]) {
    try {
      const res = await fetch(url, { method, redirect: "follow", signal: AbortSignal.timeout(20_000), headers: { "user-agent": "frontend-design-mastery link check" } });
      if (res.ok || method === "GET") return res.status;
    } catch (e) {
      if (method === "GET") return (e as Error).name === "TimeoutError" ? "timeout" : "network error";
    }
  }
  return "unreachable";
}

const urls = [...where.keys()].sort();
const results: [string, number | string][] = [];
for (let i = 0; i < urls.length; i += 8) {
  const batch = urls.slice(i, i + 8);
  results.push(...(await Promise.all(batch.map(async (u) => [u, await status(u)] as [string, number | string]))));
}

const broken = results.filter(([, s]) => typeof s === "number" && s >= 400 && !UNVERIFIABLE.has(s));
const unverified = results.filter(([, s]) => typeof s !== "number" || UNVERIFIABLE.has(s));
const row = ([u, s]: [string, number | string]) => `| ${u} | ${s} | ${[...where.get(u)!].join(", ")} |`;
const report = [
  `Checked ${urls.length} external links: ${urls.length - broken.length - unverified.length} OK, ${broken.length} broken, ${unverified.length} could not be verified.`,
  ...(broken.length ? ["", "### Broken", "", "| Link | Status | Found in |", "|---|---|---|", ...broken.map(row)] : []),
  ...(unverified.length ? ["", "### Could not verify (blocks automated requests, rate-limited or timed out)", "", "| Link | Status | Found in |", "|---|---|---|", ...unverified.map(row)] : []),
].join("\n");

writeFileSync(join(ROOT, "link-report.md"), report + "\n");
console.log(report);
process.exitCode = broken.length ? 1 : 0;
