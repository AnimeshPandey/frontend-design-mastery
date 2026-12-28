/**
 * The authorization layer of an MCP server over HTTP, and the three decisions its client makes.
 * Follows the MCP authorization specification, revision 2026-07-28.
 * Out of the model: the token signature check. `verify` stands for it.
 */

export interface Claims {
  iss: string;
  sub: string;
  /** The server the token was issued for. */
  aud: string;
  /** Space separated, as OAuth writes it. */
  scope: string;
  /** Seconds since 1970. */
  exp: number;
}

export interface Tool {
  scope: string;
  /** Gets the user's id, never the token the client sent. */
  run: (args: Record<string, unknown>, subject: string) => unknown;
}

export interface ServerConfig {
  /** The canonical URI of this server, no trailing slash. */
  resource: string;
  authorizationServers: string[];
  /** What a first sign in asks for. The rest is asked when a call needs it. */
  basicScopes: string[];
  tools: Record<string, Tool>;
  /** Returns the claims of a token whose signature is good, or null. */
  verify: (token: string) => Claims | null;
  /** Seconds since 1970. */
  now: () => number;
}

export interface McpRequest {
  headers: { authorization?: string };
  body: { id: number; method: string; params?: { name?: string; arguments?: Record<string, unknown> } };
}

export interface McpResponse {
  status: number;
  headers: Record<string, string>;
  body?: unknown;
}

export function metadataUrl(resource: string): string {
  const url = new URL(resource);
  const path = url.pathname === "/" ? "" : url.pathname;
  return `${url.origin}/.well-known/oauth-protected-resource${path}`;
}

export function createMcpServerAuthorization(config: ServerConfig) {
  const challenge = (status: 401 | 403, fields: Record<string, string>): McpResponse => ({
    status,
    headers: {
      "www-authenticate":
        "Bearer " +
        Object.entries({ ...fields, resource_metadata: metadataUrl(config.resource) })
          .map(([key, value]) => `${key}="${value}"`)
          .join(", "),
    },
  });

  /** Why this token cannot be used here, or null when it can. */
  const refusal = (claims: Claims): string | null => {
    if (!config.authorizationServers.includes(claims.iss)) return "untrusted issuer";
    if (claims.aud !== config.resource) return "token is for another server";
    if (claims.exp <= config.now()) return "token expired";
    return null;
  };

  return {
    /** Served at `metadataUrl(resource)`, with no token needed. */
    metadata: () => ({
      resource: config.resource,
      authorization_servers: config.authorizationServers,
      scopes_supported: config.basicScopes,
    }),

    handle(request: McpRequest): McpResponse {
      const { id, method, params } = request.body;
      const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? "")?.[1];
      if (!token) return challenge(401, { scope: config.basicScopes.join(" ") });

      const claims = config.verify(token);
      const why = claims ? refusal(claims) : "bad signature";
      if (!claims || why) return challenge(401, { error: "invalid_token", error_description: why! });

      const reply = (body: object): McpResponse => ({
        status: 200,
        headers: { "content-type": "application/json" },
        body: { jsonrpc: "2.0", id, ...body },
      });

      if (method !== "tools/call") return reply({ error: { code: -32601, message: "Method not found" } });
      const name = params?.name ?? "";
      const tool = Object.hasOwn(config.tools, name) ? config.tools[name]! : undefined;
      if (!tool) return reply({ error: { code: -32602, message: `Unknown tool: ${name}` } });

      if (!claims.scope.split(" ").includes(tool.scope)) {
        return challenge(403, { error: "insufficient_scope", scope: tool.scope });
      }
      const text = String(tool.run(params?.arguments ?? {}, claims.sub));
      return reply({ result: { content: [{ type: "text", text }] } });
    },
  };
}

/** The `key="value"` pairs of a `WWW-Authenticate: Bearer` header. */
export function readChallenge(header: string): Record<string, string> {
  return Object.fromEntries([...header.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1]!, m[2]!]));
}

/** Step up: ask for what was granted before and what this call needs. */
export function scopesToRequest(granted: string, challenged: string): string {
  return [...new Set(`${granted} ${challenged}`.split(" ").filter(Boolean))].join(" ");
}

/**
 * The `iss` check on an authorization response (RFC 9207). The strings are compared as they
 * are: no lower casing, no trailing slash clean up.
 */
export function issuerAllowed(recorded: string, received: string | undefined, advertised: boolean): boolean {
  if (received === undefined) return !advertised;
  return received === recorded;
}
