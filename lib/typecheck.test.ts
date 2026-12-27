import { describe, expect, it } from "vitest";
import { score, typecheck } from "./typecheck.js";

describe("typecheck", () => {
  it("reports errors with file and line, and emits inferred declarations", () => {
    const out = typecheck({ "a.ts": 'export const n: number = "x";\nexport const t = [1, "two"];\n' });
    expect(out.findings.map((f) => [f.file, f.line, f.code])).toEqual([["a.ts", 1, 2322]]);
    expect(out.declarations["a.ts"]).toContain("t: (string | number)[]");
  });

  it("scores wrong and right probes against a subject", () => {
    const s = score("export function double(n: number) { return n * 2; }", "double", [
      { code: "double(2);", wrong: false },
      { code: 'double("2");', wrong: true },
    ]);
    expect(s).toEqual({ caught: 1, wrong: 1, falseAlarms: 0 });
  });

  it("refuses to score when a probe imports a name that does not exist", () => {
    expect(() => score("export const a = 1;", "missing", [])).toThrow(/cannot import/);
  });
});
