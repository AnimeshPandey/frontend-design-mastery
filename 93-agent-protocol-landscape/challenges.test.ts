import { describe, expect, it } from "vitest";

const ready = { initialized: true, declaredModes: ["inline", "fullscreen"] };

describe("Challenge 1 — validate a view's postMessage against the JSON-RPC contract", () => {
  it("accepts well-formed requests, notifications and responses", async () => {
    // @ts-expect-error challenge
    const { validateMessage } = await import("./agent-protocol-landscape.js");
    expect(validateMessage({ jsonrpc: "2.0", id: 1, method: "ui/initialize", params: { appCapabilities: {} } }, { initialized: false, declaredModes: [] })).toEqual([]);
    expect(validateMessage({ jsonrpc: "2.0", method: "ui/notifications/size-changed", params: { width: 0, height: 480 } }, ready)).toEqual([]);
    expect(validateMessage({ jsonrpc: "2.0", id: "a1", method: "tools/call", params: { name: "listRefunds", arguments: {} } }, ready)).toEqual([]);
    expect(validateMessage({ jsonrpc: "2.0", id: 7, result: { content: [] } }, ready)).toEqual([]);
    expect(validateMessage({ jsonrpc: "2.0", id: 7, error: { code: -32601, message: "Method not found" } }, ready)).toEqual([]);
    expect(validateMessage({ jsonrpc: "2.0", id: 2, method: "ping" }, { initialized: false, declaredModes: [] })).toEqual([]);
  });

  it("names what is wrong", async () => {
    // @ts-expect-error challenge
    const { validateMessage } = await import("./agent-protocol-landscape.js");
    const one = (m: unknown, s = ready) => {
      const e = validateMessage(m, s);
      expect(e).toHaveLength(1);
      return e[0];
    };
    expect(one("hello")).toMatch(/object/);
    expect(one({ jsonrpc: "1.0", id: 1, method: "ping" })).toMatch(/jsonrpc/);
    expect(one({ jsonrpc: "2.0", id: 1.5, method: "ping" })).toMatch(/id/);
    expect(one({ jsonrpc: "2.0", id: null, method: "ping" })).toMatch(/id/);
    expect(one({ jsonrpc: "2.0", id: 1, method: "ping", params: "x" })).toMatch(/params/);
    expect(one({ jsonrpc: "2.0", id: 1, result: 1, error: { code: 1, message: "x" } })).toMatch(/result or error/);
    expect(one({ jsonrpc: "2.0", id: 1, error: { code: "E1", message: "x" } })).toMatch(/error/);
    expect(one({ jsonrpc: "2.0", id: 1, method: "host/readCookies" })).toMatch(/method/);
    expect(one({ jsonrpc: "2.0", method: "ui/initialize", params: {} }, { initialized: false, declaredModes: [] })).toMatch(/request/);
    expect(one({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "x" } }, { initialized: false, declaredModes: [] })).toMatch(/initiali/);
    expect(one({ jsonrpc: "2.0", method: "ui/notifications/size-changed", params: { width: -1 } })).toMatch(/width/);
    expect(one({ jsonrpc: "2.0", id: 1, method: "ui/open-link", params: { url: "javascript:alert(1)" } })).toMatch(/url/);
    expect(one({ jsonrpc: "2.0", id: 1, method: "ui/request-display-mode", params: { mode: "pip" } })).toMatch(/mode/);
    expect(one({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { arguments: {} } })).toMatch(/name/);
  });
});

describe("Challenge 2 — negotiate a version and extensions", () => {
  it("picks the highest common version and keeps only compatible extensions", async () => {
    // @ts-expect-error challenge
    const { negotiate } = await import("./agent-protocol-landscape.js");
    const client = {
      versions: ["2025-11-25", "2026-07-28"],
      extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app", "text/uri-list"] }, "example.com/voice": { codec: "opus" }, "example.com/only-client": {} },
    };
    const server = {
      versions: ["2025-06-18", "2025-11-25", "2026-07-28"],
      extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] }, "example.com/voice": { codec: "pcm" }, "io.modelcontextprotocol/tasks": {} },
    };
    expect(negotiate(client, server)).toEqual({
      version: "2026-07-28",
      extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } },
      dropped: ["example.com/only-client", "example.com/voice", "io.modelcontextprotocol/tasks"],
    });
    expect(negotiate({ versions: ["2025-06-18"], extensions: {} }, { versions: ["2025-11-25", "2025-06-18"], extensions: {} })).toEqual({ version: "2025-06-18", extensions: {}, dropped: [] });
    expect(negotiate({ versions: ["2026-07-28"], extensions: { a: { m: ["x"] } } }, { versions: ["2026-07-28"], extensions: { a: { m: ["y"] } } })).toEqual({ version: "2026-07-28", extensions: {}, dropped: ["a"] });
  });

  it("fails with the versions the server supports when there is none in common", async () => {
    // @ts-expect-error challenge
    const { negotiate } = await import("./agent-protocol-landscape.js");
    expect(() => negotiate({ versions: ["2026-07-28"], extensions: {} }, { versions: ["2025-06-18", "2025-11-25"], extensions: {} })).toThrow(/2025-06-18, 2025-11-25/);
  });
});
