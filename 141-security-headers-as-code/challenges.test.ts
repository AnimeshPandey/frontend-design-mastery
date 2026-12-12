import { describe, expect, it } from "vitest";

const KNOWN = ["default-src", "script-src", "style-src", "img-src", "connect-src", "frame-ancestors", "object-src", "base-uri", "upgrade-insecure-requests", "report-to"];

describe("Challenge 1: compile a CSP header from a typed policy", () => {
  it("orders directives, quotes keywords, nonces and hashes, and drops repeats", async () => {
    // @ts-expect-error challenge
    const { compileCsp } = await import("./security-headers-as-code.js");
    expect(
      compileCsp(
        {
          "script-src": ["nonce-r4nd0m", "strict-dynamic", "https:", "'strict-dynamic'"],
          "object-src": ["none"],
          "default-src": ["self"],
          "img-src": ["self", "data:", "*.cdn.example"],
          "upgrade-insecure-requests": [],
          "base-uri": ["'none'"],
        },
        KNOWN,
      ),
    ).toBe("default-src 'self'; base-uri 'none'; img-src 'self' data: *.cdn.example; object-src 'none'; script-src 'nonce-r4nd0m' 'strict-dynamic' https:; upgrade-insecure-requests");
    expect(compileCsp({ "style-src": ["sha256-abc=", "unsafe-inline"] }, KNOWN)).toBe("style-src 'sha256-abc=' 'unsafe-inline'");
  });

  it("rejects unknown directives and 'none' mixed with other sources", async () => {
    // @ts-expect-error challenge
    const { compileCsp } = await import("./security-headers-as-code.js");
    expect(() => compileCsp({ "script-src-elm": ["self"] }, KNOWN)).toThrow(/script-src-elm/);
    expect(() => compileCsp({ "img-src": ["none", "self"] }, KNOWN)).toThrow(/none/);
    expect(compileCsp({}, KNOWN)).toBe("");
  });
});

describe("Challenge 2: decide whether several CSP headers allow a source", () => {
  const self = "https://app.example";

  it("requires every policy to allow it, falling back to default-src", async () => {
    // @ts-expect-error challenge
    const { allows } = await import("./security-headers-as-code.js");
    const a = "default-src 'self' https://api.example; connect-src 'none'";
    const b = "connect-src https://api.example; script-src https://api.example";
    expect(allows([a, b], "connect-src", "https://api.example", self)).toBe(false);
    expect(allows([a, b], "script-src", "https://api.example", self)).toBe(true);
    expect(allows([a, b], "script-src", self, self)).toBe(false);
    expect(allows([a], "img-src", self, self)).toBe(true);
    expect(allows([b], "img-src", "https://evil.example", self)).toBe(true);
  });

  it("matches scheme sources and the wildcard, and treats an empty list as allowing", async () => {
    // @ts-expect-error challenge
    const { allows } = await import("./security-headers-as-code.js");
    expect(allows(["img-src https:"], "img-src", "https://any.example", self)).toBe(true);
    expect(allows(["img-src https:"], "img-src", "http://any.example", self)).toBe(false);
    expect(allows(["img-src *"], "img-src", "https://any.example", self)).toBe(true);
    expect(allows(["img-src *", "img-src 'self'"], "img-src", "https://any.example", self)).toBe(false);
    expect(allows([], "script-src", "https://evil.example", self)).toBe(true);
  });
});
