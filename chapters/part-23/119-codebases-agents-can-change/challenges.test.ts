import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const graph: Record<string, string[]> = {
  "src/money.ts": [],
  "src/price.ts": ["src/money.ts"],
  "src/cart.ts": ["src/price.ts", "src/ids.ts"],
  "src/ids.ts": ["src/cart.ts"],
  "src/banner.ts": [],
  "src/price.test.ts": ["src/price.ts"],
  "src/cart.test.ts": ["src/cart.ts"],
  "src/banner.test.ts": ["src/banner.ts"],
};
const TESTS = ["src/price.test.ts", "src/cart.test.ts", "src/banner.test.ts"];

describe("Challenge 1: pick the tests a change can affect", () => {
  it("follows imports backwards from the changed files, through cycles", async () => {
    // @ts-expect-error challenge
    const { affectedTests } = await import("./codebases-agents-can-change.js");
    expect(affectedTests(["src/money.ts"], graph, TESTS)).toEqual(["src/cart.test.ts", "src/price.test.ts"]);
    expect(affectedTests(["src/ids.ts"], graph, TESTS)).toEqual(["src/cart.test.ts"]);
    expect(affectedTests(["src/banner.test.ts"], graph, TESTS)).toEqual(["src/banner.test.ts"]);
    expect(affectedTests(["README.md"], graph, TESTS)).toEqual([]);
  });

  it("runs everything when a shared config file changes", async () => {
    // @ts-expect-error challenge
    const { affectedTests } = await import("./codebases-agents-can-change.js");
    expect(affectedTests(["tsconfig.json"], graph, TESTS, { global: ["tsconfig.json", "package.json"] })).toEqual([...TESTS].sort());
  });

  it("property: a test is picked exactly when it reaches a changed file through imports", async () => {
    // @ts-expect-error challenge
    const { affectedTests } = await import("./codebases-agents-can-change.js");
    const rng = mulberry32(119);
    for (let round = 0; round < 30; round++) {
      const files = Array.from({ length: 25 }, (_, i) => `f${i}.ts`);
      const tests = Array.from({ length: 6 }, (_, i) => `t${i}.test.ts`);
      const g: Record<string, string[]> = {};
      for (const f of [...files, ...tests]) g[f] = Array.from({ length: rng.int(0, 3) }, () => files[rng.int(0, 24)]!);
      const changed = [files[rng.int(0, 24)]!];
      const reaches = (from: string) => {
        const seen = new Set<string>();
        const stack = [from];
        while (stack.length) {
          const f = stack.pop()!;
          if (changed.includes(f)) return true;
          if (seen.has(f)) continue;
          seen.add(f);
          stack.push(...(g[f] ?? []));
        }
        return false;
      };
      expect(affectedTests(changed, g, tests)).toEqual(tests.filter(reaches).sort());
    }
  });
});

describe("Challenge 2: check imports against layer boundaries", () => {
  const layers = [
    { name: "app", path: "src/app", mayImport: ["features", "ui", "domain"] },
    { name: "features", path: "src/features", mayImport: ["ui", "domain"] },
    { name: "ui", path: "src/ui", mayImport: [] },
    { name: "domain", path: "src/domain", mayImport: [] },
    { name: "domain-testing", path: "src/domain/testing", mayImport: ["domain"] },
  ];

  it("resolves relative and @/ imports and reports layers that may not depend on each other", async () => {
    // @ts-expect-error challenge
    const { checkBoundaries } = await import("./codebases-agents-can-change.js");
    const imports = {
      "src/features/cart/Cart.ts": ["../../ui/Button", "@/domain/price", "react", "./CartRow"],
      "src/ui/Button.ts": ["@/features/cart/Cart", "../domain/money"],
      "src/domain/price.ts": ["./money", "../ui/format"],
      "src/domain/testing/fixtures.ts": ["../price", "@/domain/testing/builders"],
      "scripts/seed.ts": ["../src/features/cart/Cart"],
    };
    expect(checkBoundaries(imports, layers)).toEqual([
      { file: "src/ui/Button.ts", imports: "src/features/cart/Cart", from: "ui", to: "features" },
      { file: "src/ui/Button.ts", imports: "src/domain/money", from: "ui", to: "domain" },
      { file: "src/domain/price.ts", imports: "src/ui/format", from: "domain", to: "ui" },
    ]);
  });

  it("uses the most specific layer for a path and ignores imports that leave the tree", async () => {
    // @ts-expect-error challenge
    const { checkBoundaries } = await import("./codebases-agents-can-change.js");
    expect(checkBoundaries({ "src/domain/money.ts": ["./testing/fixtures"] }, layers)).toEqual([
      { file: "src/domain/money.ts", imports: "src/domain/testing/fixtures", from: "domain", to: "domain-testing" },
    ]);
    expect(checkBoundaries({ "src/domainx/a.ts": ["../ui/b"], "src/app/a.ts": ["../../../outside"] }, layers)).toEqual([]);
  });
});
