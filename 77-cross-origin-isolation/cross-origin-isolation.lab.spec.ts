import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

let site: Server;
let cdn: Server;
let siteOrigin = "";
let cdnOrigin = "";
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==", "base64");

test.beforeAll(async () => {
  site = createServer((req, res) => {
    const isolated = req.url === "/isolated";
    res.writeHead(200, { "content-type": "text/html", ...(isolated ? { "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" } : {}) }).end("<!doctype html><title>lab</title>");
  });
  cdn = createServer((req, res) => res.writeHead(200, { "content-type": "image/gif", ...(req.url === "/corp.gif" ? { "cross-origin-resource-policy": "cross-origin" } : {}) }).end(PIXEL));
  await Promise.all([site, cdn].map((s) => new Promise<void>((done) => s.listen(0, "127.0.0.1", done))));
  siteOrigin = `http://localhost:${(site.address() as AddressInfo).port}`;
  cdnOrigin = `http://127.0.0.1:${(cdn.address() as AddressInfo).port}`;
});

test.afterAll(() => {
  site.close();
  cdn.close();
});

const probe = (cdn: string) => {
  const load = (src: string) =>
    new Promise<string>((done) => {
      const img = new Image();
      img.onload = () => done("loaded");
      img.onerror = () => done("blocked");
      img.src = src;
    });
  return Promise.all([load(`${cdn}/plain.gif`), load(`${cdn}/corp.gif`)]).then(([plain, corp]) => ({
    isolated: self.crossOriginIsolated,
    sharedMemory: typeof SharedArrayBuffer === "function",
    plain,
    corp,
  }));
};

test("lab 77 COOP and COEP isolate the page and require CORP on cross-origin embeds", async ({ page }) => {
  await page.goto(`${siteOrigin}/plain`);
  expect(await page.evaluate(probe, cdnOrigin)).toMatchObject({ isolated: false, plain: "loaded", corp: "loaded" });
  await page.goto(`${siteOrigin}/isolated`);
  expect(await page.evaluate(probe, cdnOrigin)).toEqual({ isolated: true, sharedMemory: true, plain: "blocked", corp: "loaded" });
});
