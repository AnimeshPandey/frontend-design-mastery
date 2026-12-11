import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

let page$: Server;
let api: Server;
let pageOrigin = "";
let apiOrigin = "";
const seen: string[] = [];

test.beforeAll(async () => {
  page$ = createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>page</title>"));
  api = createServer((req, res) => {
    seen.push(`${req.method} ${req.url}`);
    const h: Record<string, string> = {};
    if (req.url !== "/none") h["access-control-allow-origin"] = req.url === "/star" ? "*" : pageOrigin;
    if (req.method === "OPTIONS" && req.url === "/allowed") h["access-control-allow-headers"] = "x-trace";
    if (req.url === "/allowed") h["access-control-allow-credentials"] = "true";
    res.writeHead(req.method === "OPTIONS" ? 204 : 200, h).end(req.method === "OPTIONS" ? undefined : "ok");
  });
  await Promise.all([page$, api].map((s) => new Promise<void>((done) => s.listen(0, "127.0.0.1", done))));
  pageOrigin = `http://127.0.0.1:${(page$.address() as AddressInfo).port}`;
  apiOrigin = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});

test.afterAll(() => {
  page$.close();
  api.close();
});

test("lab 72 CORS: the allowlist, preflights and credentials", async ({ page }) => {
  await page.goto(pageOrigin);
  const r = await page.evaluate(async (api) => {
    const attempt = (path: string, init?: RequestInit) =>
      fetch(api + path, init).then(
        (res) => res.text(),
        () => "blocked",
      );
    return {
      noHeader: await attempt("/none"),
      exactOrigin: await attempt("/allowed"),
      customHeaderAllowed: await attempt("/allowed", { headers: { "x-trace": "1" } }),
      customHeaderNotAllowed: await attempt("/star", { headers: { "x-trace": "1" } }),
      wildcardWithCredentials: await attempt("/star", { credentials: "include" }),
      exactOriginWithCredentials: await attempt("/allowed", { credentials: "include" }),
    };
  }, apiOrigin);
  expect(r).toEqual({
    noHeader: "blocked",
    exactOrigin: "ok",
    customHeaderAllowed: "ok",
    customHeaderNotAllowed: "blocked",
    wildcardWithCredentials: "blocked",
    exactOriginWithCredentials: "ok",
  });
  expect(seen).toContain("OPTIONS /allowed");
  expect(seen).toContain("OPTIONS /star");
  expect(seen).not.toContain("GET /star?never");
});
