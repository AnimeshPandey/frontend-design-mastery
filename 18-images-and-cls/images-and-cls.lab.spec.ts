import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("lab 18 reserved image box has height", async ({ page }) => {
  const url = pathToFileURL(resolve("labs/fixtures/images-cls.html")).href;
  await page.goto(url);
  const lab = await page.evaluate(
    () =>
      (window as unknown as { __lab: { reservedHeight: number; hasAspect: boolean } })
        .__lab,
  );
  expect(lab.reservedHeight).toBeGreaterThan(100);
  expect(lab.hasAspect).toBe(true);
});
