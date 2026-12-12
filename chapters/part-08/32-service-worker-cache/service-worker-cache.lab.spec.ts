import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("lab 32 reports serviceWorker capability", async ({ page }) => {
  const url = pathToFileURL(resolve("labs/fixtures/service-worker.html")).href;
  await page.goto(url);
  const lab = await page.evaluate(
    () =>
      (
        window as unknown as {
          __lab: { serviceWorkerInNavigator: boolean; secureContext: boolean };
        }
      ).__lab,
  );
  expect(typeof lab.serviceWorkerInNavigator).toBe("boolean");
  // file:// may not be a secure context; still assert the probe ran
  expect(lab).toBeTruthy();
});
