import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { diagramAlt, diagramSvg } from "./diagram.js";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    level: { type: "string", default: "L5" },
    part: { type: "string" },
    builds: { type: "string", default: "" },
    boxes: { type: "string", default: "input,model,metric" },
  },
});
const [nn, slug] = positionals;
if (!nn || !/^\d{2,3}$/.test(nn) || !slug || !/^[a-z0-9-]+$/.test(slug) || !values.part) {
  console.error('Usage: npm run new:chapter -- NN slug --part 13 [--level L5] [--builds 09,25] [--boxes "a,b,c"]');
  process.exit(1);
}

const ROOT = resolve(import.meta.dirname, "..");
const name = `${nn}-${slug}`;
const dir = `chapters/part-${String(values.part).padStart(2, "0")}/${name}`;
const abs = join(ROOT, dir);
if (existsSync(abs)) {
  console.error(`${dir} already exists`);
  process.exit(1);
}

const title = slug
  .split("-")
  .map((w) => (["and", "of", "for", "to", "the"].includes(w) ? w : w[0]!.toUpperCase() + w.slice(1)))
  .join(" ");
const boxes = values.boxes.split(",").map((s) => s.trim()).slice(0, 3);
const camel = slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const factory = `create${camel[0]!.toUpperCase()}${camel.slice(1)}`;
const builds = values.builds ? values.builds.split(",").map((s) => s.trim().padStart(2, "0")).join(", ") : "all";
const todo = (what: string) => `TODO(scaffold): ${what}`;

const readme = `# ${nn} · ${title}

> Level: ${values.level} · Part ${values.part} · Builds on: ${builds}

## The problem

${todo("the problem, with a concrete failure and numbers from the demo")}

## How it works

![${diagramAlt(boxes)}](diagram.svg)

${todo("the mechanism, naming the exported functions and quoting RESULT numbers")}

## The code

- [\`${factory}\`](${slug}.ts)

## Run it

\`\`\`bash
npx tsx ${dir}/demo.ts
npx vitest run ${dir}
\`\`\`

<!-- demo-output:start -->
\`\`\`text
\`\`\`
<!-- demo-output:end -->

## Trade-offs

${todo("what each option costs")}

**Model limits:** ${todo("what the model omits and why the number still teaches the point")}

## How it's done in production

${todo("three or more curl-verified primary sources")}

## Interview angle

${Array.from({ length: 8 }, (_, i) => `${i + 1}. ${todo("question")} *Hint:* ${todo("hint")} *Follow-up:* ${todo("follow-up")}`).join("\n")}

## Red flags

${Array.from({ length: 4 }, () => `- ${todo("red flag")}`).join("\n")}

## Challenges

1. \`challengeOne\`: ${todo("first challenge")}
2. \`challengeTwo\`: ${todo("second challenge")}

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/${dir}).

## Go further

${todo("adjacent chapters and one deeper source")}
`;

const code = `export function ${factory}() {
  throw new Error("${todo("implement")}");
}
`;

const test = `import { describe, expect, it } from "vitest";
import { ${factory} } from "./${slug}.js";

describe("${slug}", () => {
  it.todo("${todo("example and property tests")}");
  it("exports the factory", () => {
    expect(typeof ${factory}).toBe("function");
  });
});
`;

const demo = `import { result, section } from "../../../lib/demo-format.js";
import { ${factory} } from "./${slug}.js";

section("MODEL: ${title}");
void ${factory};
result(["${todo("result line")}"]);
`;

const challenges = `import { describe, expect, it } from "vitest";

describe("Challenge 1", () => {
  it("${todo("first challenge test")}", async () => {
    // @ts-expect-error challenge
    const { challengeOne } = await import("./${slug}.js");
    expect(challengeOne()).toBe(true);
  });
});

describe("Challenge 2", () => {
  it("${todo("second challenge test")}", async () => {
    // @ts-expect-error challenge
    const { challengeTwo } = await import("./${slug}.js");
    expect(challengeTwo()).toBe(true);
  });
});
`;

const svg = diagramSvg(`${nn} · ${title}`, boxes);

mkdirSync(abs);
writeFileSync(join(abs, "README.md"), readme);
writeFileSync(join(abs, `${slug}.ts`), code);
writeFileSync(join(abs, `${slug}.test.ts`), test);
writeFileSync(join(abs, "demo.ts"), demo);
writeFileSync(join(abs, "challenges.test.ts"), challenges);
writeFileSync(join(abs, "diagram.svg"), svg);
console.log(`Created ${dir}/ with diagram.svg. Replace every TODO(scaffold) marker; check:contract fails until then.`);
