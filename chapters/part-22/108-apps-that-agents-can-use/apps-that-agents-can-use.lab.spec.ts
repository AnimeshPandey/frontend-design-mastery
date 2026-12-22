import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

const PAGE = `<!doctype html><title>lab</title>
<main>
  <button id="named" aria-label="Delete issue"><svg width="16" height="16" aria-hidden="true"><rect width="16" height="16"/></svg></button>
  <button id="unnamed"><svg width="16" height="16" aria-hidden="true"><rect width="16" height="16"/></svg></button>
  <label>Assignee <input id="assignee"></label>
  <input id="bare" placeholder="">
</main>`;

let server: Server;
let origin = "";

test.beforeAll(async () => {
  server = createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end(PAGE));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});

test.afterAll(() => server.close());

test("lab 108 an icon button without a label has no accessible name, so an agent reading the tree cannot tell what it does", async ({ page }) => {
  await page.goto(origin);
  await expect(page.getByRole("button", { name: "Delete issue" })).toHaveCount(1);
  await expect(page.getByRole("textbox", { name: "Assignee" })).toHaveCount(1);
  await expect(page.locator("#unnamed")).toHaveAccessibleName("");
  await expect(page.locator("#bare")).toHaveAccessibleName("");
  const tree = await page.locator("main").ariaSnapshot();
  expect(tree).toContain('button "Delete issue"');
  expect(tree).toMatch(/- button\s*$/m);
});

test("lab 108 reports which agent and built-in AI APIs this engine exposes (report only)", async ({ page, browserName }, info) => {
  await page.goto(origin);
  const report = await page.evaluate(() => {
    const g = globalThis as Record<string, unknown>;
    return {
      secure: isSecureContext,
      "document.modelContext": "modelContext" in document,
      "navigator.modelContext": "modelContext" in navigator,
      "window.toolManager": "toolManager" in window,
      LanguageModel: "LanguageModel" in g,
      Summarizer: "Summarizer" in g,
      Translator: "Translator" in g,
      LanguageDetector: "LanguageDetector" in g,
      Writer: "Writer" in g,
      Rewriter: "Rewriter" in g,
      Proofreader: "Proofreader" in g,
    };
  });
  await info.attach(`apis-${browserName}.json`, { body: JSON.stringify(report, null, 2), contentType: "application/json" });
  console.log(`lab 108 ${browserName}`, JSON.stringify(report));
  expect(report.secure).toBe(true);
});
