import { describe, expect, it } from "vitest";

describe("Challenge 1 — the full SSE grammar", () => {
  it("handles every line ending, ids, event types, retry, comments, BOM and a CR split across reads", async () => {
    // @ts-expect-error challenge
    const { parseSse } = await import("./streaming-llm-output.js");
    expect(parseSse(["﻿data: a\r\ndata:b\r\n\r\n", "event: delta\nid: 7\ndata: c\n\n"])).toEqual({
      events: [
        { type: "message", data: "a\nb", id: "" },
        { type: "delta", data: "c", id: "7" },
      ],
      retry: null,
    });
    expect(parseSse(["data: x\r", "\ndata: y\r\r", ": ping\rretry: 1500\rretry: soon\rid: bad\0id\rdata\r\r"])).toEqual({
      events: [{ type: "message", data: "x\ny", id: "" }, { type: "message", data: "", id: "" }],
      retry: 1500,
    });
    expect(parseSse(["id: 1\nevent: skipped\n\ndata: keeps id\n\ndata: no blank line yet"])).toEqual({
      events: [{ type: "message", data: "keeps id", id: "1" }],
      retry: null,
    });
    expect(parseSse(["data:  two spaces\n\n"]).events[0].data).toBe(" two spaces");
  });
});

describe("Challenge 2 — hold back unclosed markdown at the tail", () => {
  it("holds back an unclosed **, backtick or link in the open block, but nothing inside a fence", async () => {
    // @ts-expect-error challenge
    const { guardTail } = await import("./streaming-llm-output.js");
    expect(guardTail("Hello **wor")).toEqual({ shown: "Hello ", held: "**wor" });
    expect(guardTail("use `npm i")).toEqual({ shown: "use ", held: "`npm i" });
    expect(guardTail("see [docs](https://ex")).toEqual({ shown: "see ", held: "[docs](https://ex" });
    expect(guardTail("done **bold** and `code` and [a](b)")).toEqual({ shown: "done **bold** and `code` and [a](b)", held: "" });
    expect(guardTail("a **b `c")).toEqual({ shown: "a ", held: "**b `c" });
    expect(guardTail("one **x\n\ntwo **y")).toEqual({ shown: "one **x\n\ntwo ", held: "**y" });
    expect(guardTail("intro\n\n```ts\nconst a = `b")).toEqual({ shown: "intro\n\n```ts\nconst a = `b", held: "" });
    expect(guardTail("")).toEqual({ shown: "", held: "" });
  });
});
