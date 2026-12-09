import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("lab 04 layout thrash fixture mounts nodes", async ({ page }) => {
  const url = pathToFileURL(
    resolve("labs/fixtures/layout-thrash.html"),
  ).href;
  await page.goto(url);
  const lab = await page.evaluate(() => (window as unknown as { __lab: { nodes: number } }).__lab);
  expect(lab.nodes).toBe(200);
});
