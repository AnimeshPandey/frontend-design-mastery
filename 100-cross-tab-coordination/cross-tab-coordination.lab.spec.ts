import { test, expect, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

let server: Server;
let origin = "";

test.beforeAll(async () => {
  server = createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>tab</title><script>window.log = [];</script>"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(() => server.close());

type Win = Window & { log: string[]; release?: () => void };

const hold = (page: Page, who: string, steal = false) =>
  page.evaluate(
    ([who, steal]) => {
      const w = window as unknown as Win;
      navigator.locks
        .request("leader", { steal }, () => {
          w.log.push(`${who} got`);
          return new Promise<void>((r) => (w.release = r));
        })
        .then(
          () => w.log.push(`${who} released`),
          (e: Error) => w.log.push(`${who} ${e.name}`),
        );
    },
    [who, steal] as const,
  );

const logOf = (page: Page) => page.evaluate(() => (window as unknown as Win).log);

test("lab 100 Web Locks: one holder across tabs, a queue, steal rejects the old holder, closing a tab releases", async ({ context }) => {
  const [a, b, c] = [await context.newPage(), await context.newPage(), await context.newPage()];
  for (const p of [a, b, c]) await p.goto(origin);
  await hold(a, "a");
  await a.waitForFunction(() => (window as unknown as Win).log.includes("a got"));
  await hold(b, "b");
  const state = await b.evaluate(async () => {
    const q = await navigator.locks.query();
    return { held: q.held?.map((l) => l.name), pending: q.pending?.map((l) => l.name) };
  });
  expect(state).toEqual({ held: ["leader"], pending: ["leader"] });
  expect(await logOf(b)).toEqual([]);
  await a.evaluate(() => (window as unknown as Win).release!());
  await b.waitForFunction(() => (window as unknown as Win).log.includes("b got"));
  expect(await logOf(a)).toEqual(["a got", "a released"]);
  await hold(c, "c", true);
  await c.waitForFunction(() => (window as unknown as Win).log.includes("c got"));
  await b.waitForFunction(() => (window as unknown as Win).log.length === 2);
  expect(await logOf(b)).toEqual(["b got", "b AbortError"]);
  await hold(a, "a2");
  expect(await logOf(a)).toEqual(["a got", "a released"]);
  await c.close();
  await a.waitForFunction(() => (window as unknown as Win).log.includes("a2 got"));
});

test("lab 100 BroadcastChannel: other tabs and other channel objects hear a message, the sending object does not", async ({ context }) => {
  const [a, b] = [await context.newPage(), await context.newPage()];
  for (const p of [a, b]) await p.goto(origin);
  const listen = (p: Page, who: string) =>
    p.evaluate((who) => {
      const w = window as unknown as Win & { ch: BroadcastChannel; other: BroadcastChannel };
      w.ch = new BroadcastChannel("sync");
      w.other = new BroadcastChannel("sync");
      w.ch.onmessage = (e) => w.log.push(`${who} ch ${e.data}`);
      w.other.onmessage = (e) => w.log.push(`${who} other ${e.data}`);
    }, who);
  await listen(a, "a");
  await listen(b, "b");
  await a.evaluate(() => (window as unknown as { ch: BroadcastChannel }).ch.postMessage("refreshed"));
  await b.waitForFunction(() => (window as unknown as Win).log.length === 2);
  await a.waitForFunction(() => (window as unknown as Win).log.length === 1);
  expect((await logOf(b)).sort()).toEqual(["b ch refreshed", "b other refreshed"]);
  expect(await logOf(a)).toEqual(["a other refreshed"]);
});
