import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { tsc } from "../../../lib/tsc.js";
import { typecheck } from "../../../lib/typecheck.js";
import {
  combinations,
  formProgram,
  readDiagnostics,
  recursionProgram,
  templateProgram,
} from "./type-check-performance.js";

const run = (source: string, flags: string[] = []) => {
  const { output, errors } = tsc({ "a.ts": source }, flags);
  return { ...readDiagnostics(output), errors };
};

describe("counters", () => {
  it("reports far fewer types once library declarations are skipped", () => {
    const checked = run("export {};\n", ["--lib", "es2022,dom"]);
    const skipped = run("export {};\n", ["--lib", "es2022,dom", "--skipLibCheck"]);
    expect(checked.types).toBeGreaterThan(10 * skipped.types);
    expect(skipped.instantiations).toBe(0);
  });

  it("skips your own declaration files too", () => {
    const files = { "own.d.ts": "declare const config: MissingType;\n", "a.ts": "export {};\n" };
    expect(tsc(files).errors).toContain(2304);
    expect(tsc(files, ["--skipLibCheck"]).errors).toEqual([]);
  });

  it("gives the same numbers on every run", () => {
    expect(run(templateProgram(10))).toEqual(run(templateProgram(10)));
  });
});

describe("limits", () => {
  it("rejects a template type with 100,000 or more members", () => {
    expect(combinations([40, 40, 40])).toBe(64_000);
    expect(run(templateProgram(40)).errors).toEqual([]);
    expect(combinations([50, 50, 50])).toBe(125_000);
    expect(run(templateProgram(50)).errors).toContain(2590);
  });

  it("stops wrapped recursion at depth 48 and tail recursion at 1000", () => {
    expect(run(recursionProgram(47, "wrapped")).errors).toEqual([]);
    expect(run(recursionProgram(48, "wrapped")).errors).toContain(5114);
    expect(run(recursionProgram(999, "tail")).errors).toEqual([]);
    expect(run(recursionProgram(1000, "tail")).errors).toContain(2589);
  });
});

describe("declarations", () => {
  it("copies an unnamed shape into every place that returns it", () => {
    const size = (style: "inferred" | "named") =>
      typecheck({ "a.ts": formProgram(style) }).declarations["a.ts"]!;
    expect(size("inferred").match(/street: string/g)).toHaveLength(3);
    expect(size("named").match(/street: string/g)).toHaveLength(1);
  });
});

it("property: the counters are read back from any output in the compiler's layout", () => {
  for (let seed = 1; seed <= 100; seed++) {
    const rng = mulberry32(seed);
    const want = { files: rng.int(1, 9_999), types: rng.int(0, 9_999_999), instantiations: rng.int(0, 9_999_999) };
    const pad = () => " ".repeat(rng.int(1, 20));
    const output = `Files:${pad()}${want.files}\nLines:${pad()}12\nTypes:${pad()}${want.types}\nInstantiations:${pad()}${want.instantiations}\n`;
    expect(readDiagnostics(output)).toEqual(want);
  }
});
