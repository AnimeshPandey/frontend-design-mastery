import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const id = process.argv[2];
if (!id) {
  console.error("Usage: npm run demo -- <chapter-id>");
  console.error("Example: npm run demo -- 01");
  process.exit(1);
}

const root = resolve(import.meta.dirname, "..");
const padded = /^\d+$/.test(id) ? id.padStart(2, "0") : id;

let dir = resolve(root, id);
if (!existsSync(resolve(dir, "demo.ts"))) {
  const found = readdirSync(root, { withFileTypes: true }).find(
    (e) => e.isDirectory() && e.name.startsWith(`${padded}-`),
  );
  if (!found) {
    console.error(`No chapter matching ${id}`);
    process.exit(1);
  }
  dir = resolve(root, found.name);
}

const tsxCli = resolve(root, "node_modules", "tsx", "dist", "cli.mjs");
const result = spawnSync(process.execPath, [tsxCli, resolve(dir, "demo.ts")], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, FORCE_COLOR: "0", TZ: "UTC" },
});
process.exit(result.status ?? 1);
