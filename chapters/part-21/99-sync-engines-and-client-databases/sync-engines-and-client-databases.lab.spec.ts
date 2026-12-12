import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

let server: Server;
let origin = "";

test.beforeAll(async () => {
  server = createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>db</title>"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(() => server.close());

test("lab 99 IndexedDB: a read waits for a large write, batches let reads in between, and an aborted batch writes nothing", async ({ page }) => {
  await page.goto(origin);
  const r = await page.evaluate(async () => {
    const open = (name: string) =>
      new Promise<IDBDatabase>((ok, fail) => {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => req.result.createObjectStore("rows", { keyPath: "id" });
        req.onsuccess = () => ok(req.result);
        req.onerror = () => fail(req.error);
      });
    const done = (tx: IDBTransaction) => new Promise<void>((ok, fail) => ((tx.oncomplete = () => ok()), (tx.onerror = tx.onabort = () => fail(tx.error))));
    const count = (db: IDBDatabase) =>
      new Promise<number>((ok) => {
        const req = db.transaction("rows", "readonly").objectStore("rows").count();
        req.onsuccess = () => ok(req.result);
      });
    const write = (db: IDBDatabase, from: number, n: number) => {
      const tx = db.transaction("rows", "readwrite");
      for (let i = from; i < from + n; i++) tx.objectStore("rows").put({ id: i, title: `issue ${i}`, status: "todo" });
      return tx;
    };

    const one = await open("one-transaction");
    const big = done(write(one, 0, 20_000));
    const seenByRead = await count(one);
    await big;

    const batched = await open("batches");
    let seenBetween = -1;
    for (let from = 0; from < 20_000; from += 500) {
      const read = from === 500 ? count(batched).then((n) => (seenBetween = n)) : null;
      await done(write(batched, from, 500));
      await read;
    }

    const aborted = await open("aborted");
    const tx = write(aborted, 0, 100);
    tx.abort();
    await done(tx).catch(() => undefined);
    return { seenByRead, seenBetween, total: await count(batched), afterAbort: await count(aborted) };
  });
  expect(r).toEqual({ seenByRead: 20_000, seenBetween: 500, total: 20_000, afterAbort: 0 });
});
