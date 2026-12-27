/**
 * Run the TypeScript 7 command line over files given as strings, for what the
 * API in `typecheck.ts` does not report: the counters behind
 * `--extendedDiagnostics`.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const BIN = join(import.meta.dirname, "..", "node_modules", "typescript7", "bin", "tsc");

export type Run = { output: string; errors: number[] };

/** One thread, no `@types`, ES2022 without the DOM unless `flags` say otherwise. */
export function tsc(files: Record<string, string>, flags: readonly string[] = []): Run {
  const names = Object.keys(files);
  const dir = mkdtempSync(join(tmpdir(), "fdm-tsc-"));
  try {
    for (const name of names) writeFileSync(join(dir, name), files[name]!);
    const args = [
      BIN,
      ..."--ignoreConfig --noEmit --singleThreaded --extendedDiagnostics".split(" "),
      ..."--target es2022 --module esnext --moduleResolution bundler --lib es2022".split(" "),
      "--types",
      "",
      ...flags,
      ...names,
    ];
    let output: string;
    try {
      output = execFileSync(process.execPath, args, { cwd: dir, encoding: "utf8", stdio: "pipe" });
    } catch (error) {
      // tsc exits non-zero when it reports errors, and still prints the counters.
      output = (error as { stdout?: string }).stdout ?? "";
      if (!output) throw error;
    }
    return { output, errors: [...output.matchAll(/error TS(\d+)/g)].map((m) => Number(m[1])) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export type Built = { errors: { code: number; message: string }[]; emitted: Record<string, string> };

/**
 * Build a small project from its `tsconfig.json`, with TypeScript 5 or 7, and
 * return the errors and the JavaScript it wrote. `files` may hold nested paths.
 */
export function buildProject(version: 5 | 7, files: Record<string, string>): Built {
  const bin = join(import.meta.dirname, "..", "node_modules", version === 7 ? "typescript7" : "typescript", "bin", "tsc");
  const dir = mkdtempSync(join(tmpdir(), "fdm-build-"));
  try {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    let output = "";
    try {
      execFileSync(process.execPath, [bin, "-p", "."], { cwd: dir, encoding: "utf8", stdio: "pipe" });
    } catch (error) {
      output = (error as { stdout?: string }).stdout ?? "";
      if (!output) throw error;
    }
    const out = join(dir, "out");
    const emitted: Record<string, string> = {};
    if (existsSync(out)) {
      for (const entry of readdirSync(out, { recursive: true, encoding: "utf8" })) {
        const name = entry.replaceAll("\\", "/");
        if (name.endsWith(".js")) emitted[name] = readFileSync(join(out, entry), "utf8").replaceAll("\r\n", "\n");
      }
    }
    const errors = [...output.matchAll(/error TS(\d+): ([^\r\n]*)/g)].map((m) => ({ code: Number(m[1]), message: m[2]! }));
    return { errors, emitted };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
