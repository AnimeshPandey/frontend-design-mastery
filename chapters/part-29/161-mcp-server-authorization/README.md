# 161 · Mcp Server Authorization

> Level: L5 · Part 29 · Builds on: 160

## The problem

An order team puts two tools on an MCP server: one finds an order, one refunds it. The server checks that the token is signed by the company's login server, then runs whatever tool is named. A token that a user granted to a calendar server is signed by the same login server, so it passes. So does a token that was only meant for reading.

The demo sends seven requests to a server that asks more of a token. Two run a tool and five are refused: no token, a token for another server, an expired one, one from an unknown issuer, and a read token asking for a refund.

## How it works

![Diagram: request, then token, then scope](diagram.svg)

The MCP authorization specification treats the server as an OAuth resource server. `createMcpServerAuthorization` follows it in four steps.

1. **No token.** It answers `401` with a `WWW-Authenticate` header that names a metadata address and the basic scope. The client reads that address to learn which authorization server to use.
2. **A token that does not belong here.** It checks the signature (`verify` stands for that), the issuer, the audience and the expiry. Any failure is `401` with `error="invalid_token"`, and no tool runs.
3. **A valid token without the scope.** It answers `403` with `error="insufficient_scope"` and the scope this call needs.
4. **A valid token with the scope.** The tool gets the user's id. It never gets the client's token, so it cannot forward it to another API.

On the client side there are three small decisions. `scopesToRequest` asks for the old scopes plus the new one, so stepping up does not lose what was granted. `issuerAllowed` compares the `iss` value in the authorization response with the recorded issuer as a plain string: a trailing slash is enough to fail. `metadataUrl` builds the well-known address, which keeps the path of the server: `/.well-known/oauth-protected-resource/mcp`.

## The code

- [`createMcpServerAuthorization`](mcp-server-authorization.ts)

## Run it

```bash
npx tsx chapters/part-29/161-mcp-server-authorization/demo.ts
npx vitest run chapters/part-29/161-mcp-server-authorization
```

<!-- demo-output:start -->
```text
MODEL: an invented order server with a read tool and a refund tool
request                        status  why                        
-----------------------------  ------  ---------------------------
no token                       401     sign in                    
token for the calendar server  401     token is for another server
expired token                  401     token expired              
token from another issuer      401     untrusted issuer           
read token, read tool          200     ran                        
read token, refund tool        403     insufficient_scope         
wider token, refund tool       200     ran                        

RESULT: 2 requests ran a tool, 5 were refused
        1 refund made
The client steps up after the 403

RESULT: ask for: orders:read orders:refund
        start at: https://orders.example.com/.well-known/oauth-protected-resource/mcp
The client checks who answered its sign in

RESULT: same issuer: true
        issuer with a trailing slash: false
        promised issuer missing: false
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
| --- | --- | --- |
| Small basic scope, step up later | A stolen or misused first token can do little | The user is interrupted when a stronger tool is first used |
| One scope per tool | Precise consent and audit | Long consent screens and many step ups |
| Signed tokens checked by the server itself | No call to the login server on each request | A revoked token works until it expires |
| Asking the login server about each token (introspection) | Revocation is seen at once | One more network call, and a dependency, on every request |

**Model limits:** `verify` is a lookup, so signatures, key rotation and clock skew are absent. The transport is left out, including the rule that an HTTP server must check the `Origin` header. Scopes are compared as whole words, with no hierarchy, and tools answer at once. There is no PKCE, redirect or token endpoint, which belong to the login server and the client. The counts come from seven invented requests, chosen so that the checks on audience, expiry, issuer and scope each refuse one.

## How it's done in production

- [MCP authorization specification, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization): the server must check that a token was issued for it and must not accept or pass on any other. Authorization is optional, and local servers over stdio should take credentials from the environment instead.
- [Authorization server discovery](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/authorization-server-discovery): the header or the well-known address, and which the client tries first.
- [Security considerations](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations): token passthrough is forbidden, and a server that calls another API gets a separate token for it.
- [RFC 9728](https://datatracker.ietf.org/doc/html/rfc9728): protected resource metadata. [RFC 8707](https://datatracker.ietf.org/doc/html/rfc8707): the `resource` parameter that binds a token to one server.
- [RFC 9207](https://datatracker.ietf.org/doc/html/rfc9207): the `iss` check. [RFC 6750](https://datatracker.ietf.org/doc/html/rfc6750): the bearer challenge and its error codes.

Checked 2026-12-28.

## Interview angle

1. Your MCP server verifies the signature of every token. What can still go wrong? *Hint:* who else does that login server sign for? *Follow-up:* where does the client say which server it wants a token for?
2. When is the answer 401 and when 403? *Hint:* would a new sign in with the same scopes help? *Follow-up:* what does the client do with each?
3. The server calls a payments API for the user. Which token does it send? *Hint:* not the one it received. *Follow-up:* how does the payments API know which user it is?
4. Why not ask for every scope at the first sign in? *Hint:* what can a model be talked into with that token? *Follow-up:* what does stepping up cost the user?
5. A tool is hidden from the list for users without the scope. Is that enough? *Hint:* a client can call a name it was never shown. *Follow-up:* where does the check have to live?
6. How does a client that has never seen your server find the login server? *Hint:* the first response is an error with a header. *Follow-up:* what if the header has no address?
7. Why compare the issuer as a plain string? *Hint:* who benefits from two addresses being treated as equal? *Follow-up:* what else must be recorded before the redirect?
8. A token leaks from a log. What limits the damage? *Hint:* three properties of the token. *Follow-up:* which of them does your server enforce?

## Red flags

- A valid signature is taken as permission to use this server.
- The client's token is forwarded to the APIs behind the server.
- A tool is protected only by leaving it out of the tool list.
- Tokens are read from the query string, where logs keep them.
- The first sign in asks for every scope the server has.
- The `401` carries no `WWW-Authenticate` header, so clients have to guess the metadata address and get no hint about scopes.

## Challenges

1. **`metadataCandidates`**: it takes the server's address. Return the metadata addresses a client tries when the `401` header names none: the one that keeps the server's path first, then the one at the root. Return one address when the server has no path.
2. **`createTokenStore`**: return `put(issuer, resource, token)` and `get(issuer, resource)`. A token saved for one server must never come back for another server or another issuer.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/161-mcp-server-authorization).

## Go further

[Chapter 160](../160-the-agent-stream-from-the-server/) is the run that such a server streams back. The authorization specification is one page plus three short ones, and it is worth reading once before you build a server that holds other people's data.
