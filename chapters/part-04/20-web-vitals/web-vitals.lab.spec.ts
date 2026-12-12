import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("lab 20 performance marks and click handler", async ({ page }) => {
  const url = pathToFileURL(resolve("labs/fixtures/web-vitals.html")).href;
  await page.goto(url);
  const lab = await page.evaluate(
    () =>
      (window as unknown as { __lab: { hero: string; markCount: number } }).__lab,
  );
  expect(lab.hero).toBe("Hero");
  expect(lab.markCount).toBeGreaterThan(0);
  await page.click("#btn");
  await expect(page.locator("#out")).not.toHaveText("");
});
