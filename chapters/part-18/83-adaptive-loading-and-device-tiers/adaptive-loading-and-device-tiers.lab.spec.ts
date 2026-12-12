import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

let server: Server;
let origin = "";

test.beforeAll(async () => {
  server = createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>lab</title>"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});

test.afterAll(() => server.close());

test("lab 83 device memory and network information exist only in Chromium", async ({ page, browserName }) => {
  await page.goto(origin);
  const r = await page.evaluate(() => ({
    secure: isSecureContext,
    deviceMemory: "deviceMemory" in navigator,
    connection: "connection" in navigator,
    cores: typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency > 0,
  }));
  const chromium = browserName === "chromium";
  expect(r).toEqual({ secure: true, deviceMemory: chromium, connection: chromium, cores: true });
});
