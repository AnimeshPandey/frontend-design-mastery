import { test, expect, type BrowserContext, type Page } from "@playwright/test";

/** Two or three tabs on one made-up origin, so that they share one database. */
async function tab(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.route("https://lab.test/", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>tab</title>" }));
  await page.goto("https://lab.test/");
  await page.evaluate(() => {
    const w = window as unknown as { log: string[]; db?: IDBDatabase; ask: (version: number, react?: "close") => void; hold: () => void; release: () => void };
    w.log = [];
    w.ask = (version, react) => {
      const request = indexedDB.open("drafts", version);
      request.onupgradeneeded = (event) => {
        w.log.push(`upgrade from ${event.oldVersion}`);
        if (!request.result.objectStoreNames.contains("notes")) request.result.createObjectStore("notes");
      };
      request.onblocked = () => w.log.push("blocked");
      request.onerror = () => w.log.push(request.error!.name);
      request.onsuccess = () => {
        w.db = request.result;
        w.db.onversionchange = () => {
          w.log.push("versionchange");
          if (react === "close") w.db!.close();
        };
        w.log.push("success");
      };
    };
    // Keep one transaction busy until release() is called.
    let held = false;
    w.hold = () => {
      held = true;
      const store = w.db!.transaction("notes", "readwrite").objectStore("notes");
      const again = () => {
        if (held) store.get("x").onsuccess = again;
      };
      again();
    };
    w.release = () => (held = false);
  });
  return page;
}

const run = (page: Page, code: string) => page.evaluate(code);
const log = (page: Page) => page.evaluate(() => (window as unknown as { log: string[] }).log);
const pause = (page: Page) => page.waitForTimeout(300);

test("an old tab that ignores versionchange blocks the upgrade and every later open", async ({ context }) => {
  const [a, b, c] = [await tab(context), await tab(context), await tab(context)];
  await run(a, "ask(1)");
  await expect.poll(() => log(a)).toContain("success");
  await run(b, "ask(2)");
  await expect.poll(() => log(b)).toEqual(["blocked"]);
  await run(c, "ask(1)");
  await pause(c);
  expect(await log(c)).toEqual([]);
  expect(await log(a)).toEqual(["upgrade from 0", "success", "versionchange"]);
  await run(a, "db.close()");
  await expect.poll(() => log(b)).toEqual(["blocked", "upgrade from 1", "success"]);
  await expect.poll(() => log(c)).toEqual(["VersionError"]);
});

test("a tab that closes on versionchange lets the upgrade through, then cannot start transactions", async ({ context }) => {
  const [a, b] = [await tab(context), await tab(context)];
  await run(a, "ask(1, 'close')");
  await expect.poll(() => log(a)).toContain("success");
  await run(b, "ask(2)");
  await expect.poll(() => log(b)).toEqual(["upgrade from 1", "success"]);
  const error = await run(a, "try { db.transaction('notes'); 'no error' } catch (e) { e.name }");
  expect(error).toBe("InvalidStateError");
});

// The spec text reads as if "blocked" fires here. Chromium and Firefox stay silent and wait.
test("a transaction that is still running delays the close, with no event", async ({ context }) => {
  const [a, b] = [await tab(context), await tab(context)];
  await run(a, "ask(1, 'close')");
  await expect.poll(() => log(a)).toContain("success");
  await run(a, "hold()");
  await run(b, "ask(2)");
  await pause(b);
  expect(await log(b)).toEqual([]);
  await run(a, "release()");
  await expect.poll(() => log(b)).toEqual(["upgrade from 1", "success"]);
});

test("a tab that called close before the upgrade was asked for", async ({ context, browserName }) => {
  test.skip(browserName === "webkit", "not measured");
  const [a, b] = [await tab(context), await tab(context)];
  await run(a, "ask(1)");
  await expect.poll(() => log(a)).toContain("success");
  await run(a, "hold(); db.close()");
  await run(b, "ask(2)");
  await pause(b);
  expect(await log(b)).toEqual(browserName === "chromium" ? ["blocked"] : []);
  await run(a, "release()");
  await expect.poll(async () => (await log(b)).at(-1)).toBe("success");
});

test("an upgrade that throws leaves the old version in place", async ({ context }) => {
  const a = await tab(context);
  await run(a, "ask(1)");
  await expect.poll(() => log(a)).toContain("success");
  await run(a, "db.close()");
  const result = await a.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const request = indexedDB.open("drafts", 2);
        request.onupgradeneeded = () => request.result.createObjectStore("notes");
        request.onsuccess = () => resolve("success");
        request.onerror = (event) => {
          event.preventDefault();
          void indexedDB.databases().then((list) => resolve(`${request.error!.name}, version ${list[0]!.version}`));
        };
      }),
  );
  expect(result).toBe("AbortError, version 1");
});
