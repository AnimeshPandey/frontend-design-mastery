import { test, expect } from "@playwright/test";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createGzip, constants } from "node:zlib";

const EVENTS = 20;
const EVERY_MS = 100;

let upstream: Server;
let proxy: Server;
let origin = "";

test.beforeAll(async () => {
  upstream = createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream", ...(req.url === "/no-transform" ? { "cache-control": "no-transform" } : {}) });
    let n = 0;
    const timer = setInterval(() => {
      res.write(`id: ${n}\ndata: {"delta":"token ${n}"}\n\n`);
      if (++n === EVENTS) {
        clearInterval(timer);
        res.end();
      }
    }, EVERY_MS);
    req.on("close", () => clearInterval(timer));
  });
  await new Promise<void>((done) => upstream.listen(0, "127.0.0.1", done));
  const up = (upstream.address() as AddressInfo).port;
  proxy = createServer((req, res) => {
    if (req.url === "/") return void res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>lab</title>");
    request({ host: "127.0.0.1", port: up, path: req.url }, (u) => {
      const keep = u.headers["cache-control"]?.includes("no-transform");
      if (keep) {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-transform" });
        u.on("data", (c: Buffer) => res.write(c)).on("end", () => res.end());
        return;
      }
      res.writeHead(200, { "content-type": "text/event-stream", "content-encoding": "gzip" });
      const gz = createGzip();
      gz.pipe(res);
      u.on("data", (c: Buffer) => (gz.write(c), req.url === "/flushed" && gz.flush(constants.Z_SYNC_FLUSH)));
      u.on("end", () => gz.end());
    }).end();
  });
  await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
  origin = `http://localhost:${(proxy.address() as AddressInfo).port}`;
});

test.afterAll(() => {
  proxy.close();
  upstream.close();
});

test("lab 111 a compressing proxy holds back a stream until it ends unless it flushes each event or honours no-transform", async ({ page, browserName }) => {
  await page.goto(origin);
  const firstEvent = (path: string) =>
    page.evaluate(async (p) => {
      const start = performance.now();
      const reader = (await fetch(p)).body!.pipeThrough(new TextDecoderStream()).getReader();
      let text = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return { first: Infinity, total: performance.now() - start };
        text += value;
        if (text.includes("data:")) {
          const first = performance.now() - start;
          while (!(await reader.read()).done);
          return { first, total: performance.now() - start };
        }
      }
    }, path);
  const buffered = await firstEvent("/buffered");
  const flushed = await firstEvent("/flushed");
  const passed = await firstEvent("/no-transform");
  console.log(`lab 111 ${browserName}`, JSON.stringify({ buffered, flushed, passed }));
  const all = EVENTS * EVERY_MS;
  expect(buffered.first).toBeGreaterThan(all * 0.8);
  expect(flushed.first).toBeLessThan(all * 0.4);
  expect(passed.first).toBeLessThan(all * 0.4);
});
