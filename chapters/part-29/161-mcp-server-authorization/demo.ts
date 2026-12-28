import { result, section, table } from "../../../lib/demo-format.js";
import {
  createMcpServerAuthorization,
  issuerAllowed,
  readChallenge,
  scopesToRequest,
  type Claims,
  type McpRequest,
} from "./mcp-server-authorization.js";

const resource = "https://orders.example.com/mcp";
const issuer = "https://login.example.com";
const now = 1_000;
const claims: Claims = { iss: issuer, sub: "user-7", aud: resource, scope: "orders:read", exp: now + 600 };

// Each token is a name here. A real server checks a signature instead.
const tokens: Record<string, Claims> = {
  good: claims,
  wide: { ...claims, scope: "orders:read orders:refund" },
  calendar: { ...claims, aud: "https://calendar.example.com/mcp" },
  old: { ...claims, exp: now - 1 },
  stranger: { ...claims, iss: "https://login.example.net" },
};

let refunds = 0;
const server = createMcpServerAuthorization({
  resource,
  authorizationServers: [issuer],
  basicScopes: ["orders:read"],
  verify: (token) => tokens[token] ?? null,
  now: () => now,
  tools: {
    find_order: { scope: "orders:read", run: (args, subject) => `order ${args.order} of ${subject}: shipped` },
    refund_order: { scope: "orders:refund", run: () => (refunds++, "refunded") },
  },
});

const call = (token: string | null, name: string): McpRequest => ({
  headers: token ? { authorization: `Bearer ${token}` } : {},
  body: { id: 1, method: "tools/call", params: { name, arguments: { order: "A-1001" } } },
});

const cases: [string, string | null, string][] = [
  ["no token", null, "find_order"],
  ["token for the calendar server", "calendar", "find_order"],
  ["expired token", "old", "find_order"],
  ["token from another issuer", "stranger", "find_order"],
  ["read token, read tool", "good", "find_order"],
  ["read token, refund tool", "good", "refund_order"],
  ["wider token, refund tool", "wide", "refund_order"],
];

section("MODEL: an invented order server with a read tool and a refund tool");
const rows = cases.map(([label, token, tool]) => {
  const response = server.handle(call(token, tool));
  const header = response.headers["www-authenticate"];
  const why = header ? readChallenge(header) : {};
  return { label, status: response.status, says: why.error_description ?? why.error ?? (header ? "sign in" : "ran") };
});
table(
  ["request", "status", "why"],
  rows.map((row) => [row.label, String(row.status), row.says]),
);
result([
  `${rows.filter((row) => row.status === 200).length} requests ran a tool, ${rows.filter((row) => row.status !== 200).length} were refused`,
  `${refunds} refund made`,
]);

section("The client steps up after the 403");
const denied = readChallenge(server.handle(call("good", "refund_order")).headers["www-authenticate"]!);
result([`ask for: ${scopesToRequest(tokens.good!.scope!, denied.scope!)}`, `start at: ${denied.resource_metadata}`]);

section("The client checks who answered its sign in");
result([
  `same issuer: ${issuerAllowed(issuer, issuer, true)}`,
  `issuer with a trailing slash: ${issuerAllowed(issuer, `${issuer}/`, true)}`,
  `promised issuer missing: ${issuerAllowed(issuer, undefined, true)}`,
]);
