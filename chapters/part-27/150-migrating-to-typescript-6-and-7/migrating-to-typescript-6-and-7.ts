/**
 * Read a `compilerOptions` object written for TypeScript 5 and say what
 * TypeScript 7 will do with it: refuse it, or behave differently.
 */

export type Options = Readonly<Record<string, unknown>>;

export type Note = {
  option: string;
  /** `removed` stops the build. `new default` changes behaviour though the config never mentions it. */
  kind: "removed" | "new default";
  fix: string;
};

const lower = (value: unknown) => String(value).toLowerCase();

const REMOVED: { option: string; when: (value: unknown) => boolean; fix: string }[] = [
  { option: "target", when: (v) => ["es3", "es5"].includes(lower(v)), fix: "es2015 or newer, and another tool if you must ship ES5" },
  { option: "downlevelIteration", when: () => true, fix: "delete it: it only affected ES5 output" },
  { option: "moduleResolution", when: (v) => ["node", "node10", "classic"].includes(lower(v)), fix: "bundler, or nodenext for code Node runs" },
  { option: "module", when: (v) => ["amd", "umd", "system", "systemjs", "none"].includes(lower(v)), fix: "esnext or preserve, and a bundler" },
  { option: "baseUrl", when: () => true, fix: "delete it and write the prefix into each paths entry" },
  { option: "esModuleInterop", when: (v) => v === false, fix: "delete it, then change `import * as x` of CommonJS to a default import" },
  { option: "allowSyntheticDefaultImports", when: (v) => v === false, fix: "delete it" },
  { option: "alwaysStrict", when: (v) => v === false, fix: "delete it and rename identifiers such as `await` or `static`" },
  { option: "outFile", when: () => true, fix: "a bundler" },
];

const DEFAULTS: { option: string; fix: string }[] = [
  { option: "strict", fix: "set false to keep the old checking, then ratchet" },
  { option: "types", fix: 'list the @types packages with globals you use, or ["*"] for all' },
  { option: "rootDir", fix: "set it to your source folder, or the output moves" },
  { option: "module", fix: "set it: CommonJS output is no longer what you get by default" },
  { option: "noUncheckedSideEffectImports", fix: "declare a module for stylesheet imports, or set false" },
];

export function upgradeNotes(options: Options): Note[] {
  const removed = REMOVED.filter((rule) => rule.option in options && rule.when(options[rule.option])).map(
    (rule): Note => ({ option: rule.option, kind: "removed", fix: rule.fix }),
  );
  // `strict` also covers each flag in its family, so it matters even when some are set.
  const changed = DEFAULTS.filter((rule) => !(rule.option in options)).map(
    (rule): Note => ({ option: rule.option, kind: "new default", fix: rule.fix }),
  );
  return [...removed, ...changed];
}

/** Options for TypeScript 7 that keep what TypeScript 5 did for this project. */
export function keepBehaviour(options: Options, sourceDir: string): Record<string, unknown> {
  const gone = new Set(upgradeNotes(options).filter((note) => note.kind === "removed").map((note) => note.option));
  const kept = Object.fromEntries(Object.entries(options).filter(([name]) => !gone.has(name)));
  return {
    strict: false,
    types: ["*"],
    rootDir: sourceDir,
    module: "commonjs",
    moduleResolution: "bundler",
    noUncheckedSideEffectImports: false,
    ...kept,
    ...(gone.has("target") ? { target: "es2015" } : {}),
  };
}

/** Rewrite `paths` so each entry starts from the config's folder. */
export function withoutBaseUrl(baseUrl: string, paths: Record<string, string[]>): Record<string, string[]> {
  const join = (target: string): string => {
    const parts: string[] = [];
    for (const part of `${baseUrl}/${target}`.split("/")) {
      if (part === "" || part === ".") continue;
      if (part === ".." && parts.length) parts.pop();
      else parts.push(part);
    }
    return `./${parts.join("/")}`;
  };
  return Object.fromEntries(Object.entries(paths).map(([key, targets]) => [key, targets.map(join)]));
}
