/**
 * What a package's users get from its types: whether their compiler finds them,
 * and which of their lines stop compiling after a release.
 */
import { typecheck } from "../../../lib/typecheck.js";

/** The `exports` field of a `package.json`, or any branch of it. */
export type Exports = string | { [key: string]: Exports };

export type Problem = "types-not-first" | "types-shared-by-import-and-require";
export type Finding = { at: string; problem: Problem };

/** Two layouts that compile in the author's project and fail in some users'. */
export function lintExports(exports: Exports, at = "exports"): Finding[] {
  if (typeof exports === "string") return [];
  const keys = Object.keys(exports);
  const findings: Finding[] = [];
  // Conditions are tried in order, so an earlier one with a `.d.ts` beside it wins.
  if (keys.includes("types") && keys[0] !== "types") findings.push({ at, problem: "types-not-first" });
  // One declaration file has one module format, and the two branches have two.
  if (keys.includes("types") && keys.includes("import") && keys.includes("require")) {
    findings.push({ at, problem: "types-shared-by-import-and-require" });
  }
  return [...findings, ...keys.flatMap((key) => lintExports(exports[key]!, `${at}[${JSON.stringify(key)}]`))];
}

/**
 * The consumer lines that compile against `before` and not against `after`.
 * `before` and `after` are the package's declarations; each line of `consumer`
 * imports from "./subject.js".
 */
export function consumerBreaks(before: string, after: string, consumer: readonly string[]): string[] {
  const failing = (declarations: string) => {
    const use = consumer.join("\n");
    const { findings } = typecheck({ "subject.ts": declarations, "use.ts": use });
    return new Set(findings.filter((f) => f.file === "use.ts").map((f) => f.line - 1));
  };
  const already = failing(before);
  const now = failing(after);
  return consumer.filter((_, i) => now.has(i) && !already.has(i));
}

/** An `exports` map that gives each module format its own code and declarations. */
export function dualExports(name: string): Exports {
  return {
    ".": {
      import: { types: `./dist/${name}.d.ts`, default: `./dist/${name}.js` },
      require: { types: `./dist/${name}.d.cts`, default: `./dist/${name}.cjs` },
    },
  };
}

/** `major` if a consumer line breaks, `patch` if the declarations say the same, `minor` otherwise. */
export function releaseType(before: string, after: string, consumer: readonly string[]): "major" | "minor" | "patch" {
  if (consumerBreaks(before, after, consumer).length) return "major";
  const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "").replace(/\s+/g, " ").trim();
  return code(before) === code(after) ? "patch" : "minor";
}
