import { describe, expect, it } from "vitest";
import { buildProject } from "../../../lib/tsc.js";

const AMBIENT = "node_modules/@types/build-env/index.d.ts";

/** Build with TypeScript 7 and return the errors, the output files and the entry's text. */
function seven(compilerOptions: object, source: string, extra: Record<string, string> = {}) {
  const built = buildProject(7, {
    "tsconfig.json": JSON.stringify({ compilerOptions: { outDir: "out", ...compilerOptions }, include: ["src"] }),
    [AMBIENT]: "declare const BUILD_ID: string;\n",
    "src/index.ts": source,
    ...extra,
  });
  const files = Object.keys(built.emitted).sort();
  return { errors: built.errors.map((e) => e.code), files, entry: built.emitted["index.js"] ?? "" };
}

const LOOSE = "export let name: string = null;\nexport const id: string = BUILD_ID;\n";

describe("Challenge 1: keepBehaviour", () => {
  it("builds an old project on 7 the way 5 built it", async () => {
    // @ts-expect-error challenge
    const { keepBehaviour } = await import("./migrating-to-typescript-6-and-7.js");
    const options = keepBehaviour({ target: "es5", downlevelIteration: true, moduleResolution: "node" }, "src");
    const built = seven(options, LOOSE);
    expect(built.errors).toEqual([]);
    expect(built.files).toEqual(["index.js"]);
    expect(built.entry).toContain("exports.id");
  });

  it("leaves a setting that was already chosen", async () => {
    // @ts-expect-error challenge
    const { keepBehaviour } = await import("./migrating-to-typescript-6-and-7.js");
    const options = keepBehaviour({ strict: true, module: "preserve", types: [] }, "app");
    expect(options).toMatchObject({ strict: true, module: "preserve", types: [], rootDir: "app" });
  });
});

describe("Challenge 2: withoutBaseUrl", () => {
  it("moves the prefix into every path", async () => {
    // @ts-expect-error challenge
    const { withoutBaseUrl } = await import("./migrating-to-typescript-6-and-7.js");
    expect(withoutBaseUrl("src", { "@app/*": ["app/*"], "@lib": ["./lib/index.ts", "../shared/lib.ts"] })).toEqual({
      "@app/*": ["./src/app/*"],
      "@lib": ["./src/lib/index.ts", "./shared/lib.ts"],
    });
    expect(withoutBaseUrl(".", { "~/*": ["*"] })).toEqual({ "~/*": ["./*"] });
  });

  it("gives paths TypeScript 7 resolves", async () => {
    // @ts-expect-error challenge
    const { withoutBaseUrl } = await import("./migrating-to-typescript-6-and-7.js");
    const paths = withoutBaseUrl("./src/", { "@app/*": ["app/*"] });
    const built = seven({ rootDir: "src", paths }, 'export { name } from "@app/name";\n', {
      "src/app/name.ts": 'export const name = "shop";\n',
    });
    expect(built.errors).toEqual([]);
  });
});
