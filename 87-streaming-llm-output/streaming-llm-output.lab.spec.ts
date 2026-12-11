import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

let server: Server;
let origin = "";
const log: string[] = [];

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const sse = { "content-type": "text/event-stream", "cache-control": "no-store" };
    if (req.url === "/") return void res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>lab 87</title>");
    if (req.url === "/events") {
      const last = req.headers["last-event-id"];
      if (last) {
        log.push(`reconnect ${last}`);
        return void res.writeHead(204).end();
      }
      return void res.writeHead(200, sse).end(": keep-alive\n\ndata: a\n\nid: 7\nretry: 50\ndata: line1\ndata: line2\n\nevent: custom\ndata: x\n\n");
    }
    if (req.url === "/stream") {
      res.writeHead(200, sse);
      res.write("data: fir");
      setTimeout(() => res.write("st\n\n"), 20);
      setTimeout(() => res.write("data: sec"), 400);
      setTimeout(() => res.end("ond\n\n"), 420);
      return;
    }
    if (req.url === "/forever") {
      res.writeHead(200, sse);
      const timer = setInterval(() => res.write("data: tick\n\n"), 30);
      req.on("close", () => {
        clearInterval(timer);
        log.push("closed");
      });
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

test("lab 87 EventSource: comments, multi-line data, named events, and reconnect with Last-Event-ID", async ({ page }) => {
  await page.goto(origin);
  const got = await page.evaluate(
    (url) =>
      new Promise<unknown[]>((resolve) => {
        const out: unknown[] = [];
        const es = new EventSource(url);
        es.onmessage = (e) => out.push({ data: e.data, id: e.lastEventId });
        es.addEventListener("custom", (e) => out.push({ type: "custom", data: (e as MessageEvent).data }));
        es.onerror = () => {
          if (es.readyState === EventSource.CLOSED) resolve(out);
        };
      }),
    `${origin}/events`,
  );
  expect(got).toEqual([{ data: "a", id: "" }, { data: "line1\nline2", id: "7" }, { type: "custom", data: "x" }]);
  expect(log).toContain("reconnect 7");
});

test("lab 87 fetch streaming: lines split across chunks are buffered, and events arrive before the response ends", async ({ page }) => {
  await page.goto(origin);
  const r = await page.evaluate(async (url) => {
    const t0 = performance.now();
    const reader = (await fetch(url)).body!.getReader();
    const decoder = new TextDecoder();
    const events: { data: string; at: number }[] = [];
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (let i = buffer.indexOf("\n\n"); i >= 0; i = buffer.indexOf("\n\n")) {
        events.push({ data: buffer.slice(0, i).replace(/^data: /, ""), at: performance.now() - t0 });
        buffer = buffer.slice(i + 2);
      }
    }
    return { data: events.map((e) => e.data), gap: events[1]!.at - events[0]!.at };
  }, `${origin}/stream`);
  expect(r.data).toEqual(["first", "second"]);
  expect(r.gap).toBeGreaterThan(250);
});

test("lab 87 AbortController: aborting a streamed fetch rejects the reader and closes the connection", async ({ page }) => {
  await page.goto(origin);
  const name = await page.evaluate(async (url) => {
    const ac = new AbortController();
    const reader = (await fetch(url, { signal: ac.signal })).body!.getReader();
    try {
      for (let n = 1; ; n++) {
        const { done } = await reader.read();
        if (done) return "ended";
        if (n === 3) ac.abort();
      }
    } catch (e) {
      return (e as Error).name;
    }
  }, `${origin}/forever`);
  expect(name).toBe("AbortError");
  await expect.poll(() => log.includes("closed")).toBe(true);
});
