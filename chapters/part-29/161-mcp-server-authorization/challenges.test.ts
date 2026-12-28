import { describe, expect, it } from "vitest";

describe("Challenge 1: where to look for the metadata", () => {
  it("lists the path address first, then the root", async () => {
    // @ts-expect-error challenge
    const { metadataCandidates } = await import("./mcp-server-authorization.js");
    expect(metadataCandidates("https://example.com/public/mcp")).toEqual([
      "https://example.com/.well-known/oauth-protected-resource/public/mcp",
      "https://example.com/.well-known/oauth-protected-resource",
    ]);
    expect(metadataCandidates("https://example.com")).toEqual(["https://example.com/.well-known/oauth-protected-resource"]);
  });
});

describe("Challenge 2: a token goes only where it was issued for", () => {
  it("keeps tokens apart by issuer and server", async () => {
    // @ts-expect-error challenge
    const { createTokenStore } = await import("./mcp-server-authorization.js");
    const store = createTokenStore();
    store.put("https://as.example.com", "https://a.example.com/mcp", "token-a");
    expect(store.get("https://as.example.com", "https://a.example.com/mcp")).toBe("token-a");
    expect(store.get("https://as.example.com", "https://b.example.com/mcp")).toBeUndefined();
    expect(store.get("https://other.example.com", "https://a.example.com/mcp")).toBeUndefined();
  });
});
