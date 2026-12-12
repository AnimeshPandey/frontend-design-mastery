import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("lab 24 CSP meta present and blocks inline without nonce", async ({
  page,
}) => {
  const url = pathToFileURL(resolve("labs/fixtures/csp.html")).href;
  await page.goto(url);
  const lab = await page.evaluate(
    () =>
      (
        window as unknown as {
          __lab: { cspMeta: boolean; inlineBlocked: boolean };
        }
      ).__lab,
  );
  expect(lab.cspMeta).toBe(true);
  expect(lab.inlineBlocked).toBe(true);
});
