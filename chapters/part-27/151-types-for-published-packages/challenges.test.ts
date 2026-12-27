import { describe, expect, it } from "vitest";
import { buildProject } from "../../../lib/tsc.js";

const DTS = "export declare const greet: () => string;\n";

describe("Challenge 1: dualExports", () => {
  it("types an import and a require of the same entry on node18, with nothing to lint", async () => {
    // @ts-expect-error challenge
    const { dualExports, lintExports } = await import("./types-for-published-packages.js");
    const exports = dualExports("index");
    expect(lintExports(exports)).toEqual([]);
    const built = buildProject(7, {
      "tsconfig.json": JSON.stringify({ compilerOptions: { module: "node18", strict: true, noEmit: true, rootDir: "src" }, include: ["src"] }),
      "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", exports }),
      "node_modules/kit/dist/index.js": 'export const greet = () => "hi";\n',
      "node_modules/kit/dist/index.cjs": 'exports.greet = () => "hi";\n',
      "node_modules/kit/dist/index.d.ts": DTS,
      "node_modules/kit/dist/index.d.cts": DTS,
      "src/a.mts": 'import { greet } from "kit";\nexport const n: string = greet();\n',
      "src/b.cts": 'import kit = require("kit");\nexport const n: string = kit.greet();\n',
    });
    expect(built.errors).toEqual([]);
  });
});

describe("Challenge 2: releaseType", () => {
  const before = "export declare function open(url: string, retries?: number): string;\n";
  const consumer = ['import { open } from "./subject.js";', 'const page: string = open("/a");'];

  it("says patch, minor or major from what the consumer can still compile", async () => {
    // @ts-expect-error challenge
    const { releaseType } = await import("./types-for-published-packages.js");
    expect(releaseType(before, before, consumer)).toBe("patch");
    expect(releaseType(before, `${before}export declare const version: string;\n`, consumer)).toBe("minor");
    expect(releaseType(before, before.replace("): string;", "): string | undefined;"), consumer)).toBe("major");
  });

  it("treats a change of comments and blank lines as a patch", async () => {
    // @ts-expect-error challenge
    const { releaseType } = await import("./types-for-published-packages.js");
    expect(releaseType(before, `/** Opens a page. */\n\n${before}`, consumer)).toBe("patch");
  });
});
