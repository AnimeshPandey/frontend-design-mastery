import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["**/challenges.test.ts"],
    exclude: ["node_modules/**"],
  },
});
