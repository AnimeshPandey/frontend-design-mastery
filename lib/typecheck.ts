/**
 * Run the real TypeScript 7 compiler over a few files given as strings.
 *
 * Chapters about types cannot prove a claim by running code, because types are
 * erased. They prove it by asking the compiler: which of these calls does it
 * reject, and what did it infer?
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { API } from "typescript7/sync";

export type Finding = { file: string; line: number; code: number; message: string };

export type Checked = {
  /** Errors, in file and line order. */
  findings: Finding[];
  /** The `.d.ts` text for each input, which shows what the compiler inferred. */
  declarations: Record<string, string>;
};

/** Extra `tsc` command-line flags, such as `["--strict", "false"]`. A later flag wins. */
export type Flags = readonly string[];

/** `files` maps a relative name such as `use.ts` to its source. TypeScript 7 has `strict` on unless you turn it off. */
export function typecheck(files: Record<string, string>, flags: Flags = []): Checked {
  const names = Object.keys(files);
  const dir = mkdtempSync(join(tmpdir(), "fdm-types-"));
  try {
    for (const name of names) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), files[name]!);
    }
    const api = new API();
    try {
      const parsed = api.parseCommandLine([
        ..."--target es2022 --module esnext --moduleResolution bundler --lib es2022,dom".split(" "),
        ..."--skipLibCheck --declaration --emitDeclarationOnly".split(" "),
        ...["--rootDir", dir, "--outDir", join(dir, "out")],
        ...flags,
      ]);
      if (parsed.errors.length) throw new Error(`bad flags: ${parsed.errors[0]!.text}`);
      const program = api.createProgram(names.map((name) => join(dir, name)), parsed.options);
      const findings: Finding[] = [];
      for (const d of [...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()]) {
        const path = String(d.fileName ?? "").replaceAll("\\", "/");
        findings.push({
          file: names.find((name) => path.endsWith(`/${name}`)) ?? path,
          line: (d.startPosition?.line ?? 0) + 1,
          code: d.code,
          message: d.text,
        });
      }
      findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.code - b.code);
      program.emit();
      const declarations: Record<string, string> = {};
      for (const name of names) {
        const out = join(dir, "out", name.replace(/\.ts$/, ".d.ts"));
        if (existsSync(out)) declarations[name] = readFileSync(out, "utf8").replaceAll("\r\n", "\n");
      }
      program.dispose();
      return { findings, declarations };
    } finally {
      api.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export type Probe = { code: string; wrong: boolean };

export type Score = {
  /** Wrong lines the compiler rejected. */
  caught: number;
  /** Wrong lines in the probe set. */
  wrong: number;
  /** Correct lines the compiler rejected. */
  falseAlarms: number;
};

/**
 * Type-check one probe per line against `subject`, a module with no imports.
 * `imports` is the list of names the probe lines use from it.
 */
export function score(subject: string, imports: string, probes: readonly Probe[], flags: Flags = []): Score {
  const header = `import { ${imports} } from "./subject.js";`;
  const use = [header, ...probes.map((p) => p.code)].join("\n");
  const { findings } = typecheck({ "subject.ts": subject, "use.ts": use }, flags);
  const broken = findings.filter((f) => f.file !== "use.ts");
  if (broken.length) throw new Error(`subject does not compile: ${broken[0]!.message}`);
  if (findings.some((f) => f.line === 1)) throw new Error(`cannot import { ${imports} }: ${findings[0]!.message}`);
  const bad = new Set(findings.map((f) => f.line));
  let caught = 0;
  let wrong = 0;
  let falseAlarms = 0;
  probes.forEach((p, i) => {
    const flagged = bad.has(i + 2);
    if (p.wrong) {
      wrong++;
      if (flagged) caught++;
    } else if (flagged) falseAlarms++;
  });
  return { caught, wrong, falseAlarms };
}
