import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "..");

export type Chapter = { name: string; num: string; part: number; rel: string; dir: string };

export function listChapters(root = ROOT): Chapter[] {
  const base = join(root, "chapters");
  return readdirSync(base)
    .filter((p) => /^part-\d{2}$/.test(p))
    .flatMap((p) =>
      readdirSync(join(base, p))
        .filter((n) => /^\d{2,3}-[a-z0-9-]+$/.test(n))
        .map((name) => ({ name, num: name.split("-")[0]!, part: Number(p.slice(5)), rel: `chapters/${p}/${name}`, dir: join(base, p, name) })),
    )
    .sort((a, b) => Number(a.num) - Number(b.num));
}
