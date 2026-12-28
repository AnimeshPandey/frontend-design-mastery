import { describe, expect, it, vi } from "vitest";
import {
  createMcpServerAuthorization,
  issuerAllowed,
  metadataUrl,
  readChallenge,
  scopesToRequest,
  type Claims,
  type McpRequest,
} from "./mcp-server-authorization.js";

const resource = "https://api.example.com/mcp";
const base: Claims = { iss: "https://as.example.com", sub: "u1", aud: resource, scope: "read", exp: 100 };

function setup(claims: Partial<Claims> = {}) {
  const run = vi.fn((_args: Record<string, unknown>, subject: string) => `for ${subject}`);
  const wipe = vi.fn(() => "wiped");
  const server = createMcpServerAuthorization({
    resource,
    authorizationServers: ["https://as.example.com"],
    basicScopes: ["read"],
    verify: (token) => (token === "t" ? { ...base, ...claims } : null),
    now: () => 50,
    tools: { look: { scope: "read", run }, wipe: { scope: "write", run: wipe } },
  });
  return { server, run, wipe };
}

const request = (authorization?: string, name = "look", method = "tools/call"): McpRequest => ({
  headers: authorization === undefined ? {} : { authorization },
  body: { id: 7, method, params: { name } },
});

describe("the server", () => {
  it("asks for a token with the basic scope only", () => {
    const response = setup().server.handle(request());
    expect(response.status).toBe(401);
    expect(readChallenge(response.headers["www-authenticate"]!)).toEqual({
      scope: "read",
      resource_metadata: "https://api.example.com/.well-known/oauth-protected-resource/mcp",
    });
  });

  it.each([
    ["another server's token", { aud: "https://other.example.com/mcp" }, "token is for another server"],
    ["an expired token", { exp: 50 }, "token expired"],
    ["an unknown issuer", { iss: "https://evil.example.net" }, "untrusted issuer"],
    ["a token with no expiry", { exp: undefined }, "token expired"],
    ["an expiry that is not a number", { exp: Number.NaN }, "token expired"],
  ])("refuses %s with 401 and runs nothing", (_label, claims, why) => {
    const { server, run } = setup(claims);
    const response = server.handle(request("Bearer t"));
    expect(response.status).toBe(401);
    expect(readChallenge(response.headers["www-authenticate"]!).error_description).toBe(why);
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses a token it cannot verify", () => {
    expect(setup().server.handle(request("Bearer forged")).status).toBe(401);
  });

  it("hands the tool the user's id and not the token", () => {
    const { server, run } = setup();
    const response = server.handle(request("Bearer t"));
    expect(run).toHaveBeenCalledWith({}, "u1");
    expect(response.body).toEqual({ jsonrpc: "2.0", id: 7, result: { content: [{ type: "text", text: "for u1" }] } });
  });

  it("answers 403 with the missing scope and runs nothing", () => {
    const { server, wipe } = setup();
    const response = server.handle(request("Bearer t", "wipe"));
    expect(response.status).toBe(403);
    expect(readChallenge(response.headers["www-authenticate"]!)).toMatchObject({ error: "insufficient_scope", scope: "write" });
    expect(wipe).not.toHaveBeenCalled();
  });

  it("matches whole scopes only", () => {
    const { server, wipe } = setup({ scope: "read rewrite" });
    expect(server.handle(request("Bearer t", "wipe")).status).toBe(403);
    expect(wipe).not.toHaveBeenCalled();
  });

  it("reports unknown tools and methods, including inherited names", () => {
    const { server } = setup();
    const code = (name: string, method?: string) =>
      (server.handle(request("Bearer t", name, method)).body as { error: { code: number } }).error.code;
    expect(code("toString")).toBe(-32602);
    expect(code("look", "tools/delete")).toBe(-32601);
  });

  it("answers bad input instead of throwing, and only after checking the token", () => {
    const { server, run } = setup();
    const headers = { authorization: "Bearer t" };
    expect(server.handle({ headers: {}, body: null }).status).toBe(401);
    expect(server.handle({ headers, body: null }).status).toBe(400);
    expect(server.handle({ headers, body: { id: 1, method: "tools/call", params: { name: ["look"] } } }).status).toBe(200);
    expect(run).not.toHaveBeenCalled();
    expect(setup({ scope: undefined }).server.handle(request("Bearer t")).status).toBe(403);
    expect(server.handle(request("Bearer t", "look", "tools/delete")).status).toBe(404);
  });

  it("publishes which authorization servers it trusts", () => {
    expect(setup().server.metadata()).toEqual({
      resource,
      authorization_servers: ["https://as.example.com"],
      scopes_supported: ["read"],
    });
  });
});

describe("the client", () => {
  it("builds the metadata address at the root too", () => {
    expect(metadataUrl("https://api.example.com")).toBe("https://api.example.com/.well-known/oauth-protected-resource");
    expect(metadataUrl("https://api.example.com/mcp?tenant=a")).toBe(
      "https://api.example.com/.well-known/oauth-protected-resource/mcp?tenant=a",
    );
  });

  it("keeps earlier scopes when it steps up", () => {
    expect(scopesToRequest("read", "write read")).toBe("read write");
    expect(scopesToRequest("", "write")).toBe("write");
  });

  it("checks the issuer as a plain string", () => {
    const as = "https://as.example.com";
    expect(issuerAllowed(as, as, false)).toBe(true);
    expect(issuerAllowed(as, "https://AS.example.com", false)).toBe(false);
    expect(issuerAllowed(as, undefined, false)).toBe(true);
    expect(issuerAllowed(as, undefined, true)).toBe(false);
  });
});

describe("any token", () => {
  it("property: a tool runs only with a trusted, unexpired token for this server that holds its scope", () => {
    let state = 7;
    const pick = <T>(values: T[]): T => values[(state = (state * 48271) % 2147483647) % values.length]!;
    for (let i = 0; i < 500; i++) {
      const claims = {
        iss: pick([base.iss, "https://evil.example.net"]),
        aud: pick([resource, `${resource}/`, "https://other.example.com/mcp"]),
        exp: pick([49, 50, 51]),
        scope: pick(["", "read", "write", "read write", "rewrite"]),
      };
      const name = pick(["look", "wipe"]);
      const { server, run, wipe } = setup(claims);
      server.handle(request("Bearer t", name));
      const need = name === "look" ? "read" : "write";
      const allowed =
        claims.iss === base.iss && claims.aud === resource && claims.exp > 50 && claims.scope.split(" ").includes(need);
      expect(run.mock.calls.length + wipe.mock.calls.length).toBe(allowed ? 1 : 0);
    }
  });
});
