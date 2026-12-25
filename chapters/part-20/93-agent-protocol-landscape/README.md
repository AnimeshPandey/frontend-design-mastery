# 93 · Agent Protocol Landscape

> Level: L6 · Part 20 · Builds on: 88, 36, 71

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/93-agent-protocol-landscape/). Bug cases on this topic: [Agent Cards and Discovery (A2A)](https://frontendcasebook.com/a2a-agent-card-discovery/), [Local MCP over stdio: Env and Secrets](https://frontendcasebook.com/local-mcp-stdio-security/), [MCP: Host, Client, and Server Roles](https://frontendcasebook.com/mcp-host-client-server/), [MCP Tools vs Giant Prompts](https://frontendcasebook.com/mcp-tools-vs-prompt/).
<!-- casebook:end -->

## The problem

One support product now speaks five protocols. The chat app talks to its agent over AG-UI. The agent reaches its tools over MCP, hands refunds to a partner's agent over A2A, and gets a refunds view back from a tool as an MCP App, an HTML page in a sandboxed iframe. Some agents describe UI as A2UI data instead. Every pair of parties runs its own version of each spec, and each spec changes every few months. A client that sends the newest version and assumes the other side supports everything works fully for only 424 of 1,000 client and server pairs in this chapter's model; the other 576 fail silently or show an empty panel. Then the iframe starts sending messages to the host page, and not all of them come from the view the host loaded.

## How it works

![Diagram: AG-UI to the app, then MCP to tools, then A2A to agents](diagram.svg)

**Which protocol sits on which edge.** `PROTOCOLS` lays out the edges. AG-UI connects an agent to the user-facing app: runs, messages, tool calls, state and interrupts as a stream of events (chapter 88). MCP connects an agent to its tools and data: JSON-RPC 2.0 over stdio or streamable HTTP. MCP Apps, an MCP extension, lets a tool declare an HTML view that the host renders in a sandboxed iframe and talks to with JSON-RPC over `postMessage`. A2A connects one agent to another, with an Agent Card at `/.well-known/agent-card.json` describing what it can do. A2UI sends UI as declarative data that the host renders with its own registered components (chapter 90). They are complementary: AG-UI's own documentation describes one agent using several at once.

**Negotiate, then degrade.** Each protocol has a way to agree on what both sides support. In MCP's 2026-07-28 revision every request carries its protocol version. A server that does not support it must answer with an `UnsupportedProtocolVersionError` listing the versions it does support, and the client retries with one they share. Optional features are extensions advertised in capabilities, such as `io.modelcontextprotocol/ui` for MCP Apps. When only one side supports an extension, that side must fall back to core behaviour or reject the request. `connect` compares the two clients over `fleet`, 1,000 pairs on mixed versions. Negotiating works for 876 pairs: 725 with every feature and 151 showing the tool's result as text because one side lacks the UI extension. The remaining 124 share no version and get a clear error the client can show. Nothing fails silently. The cost is 487 extra round trips for retries; `server/discover` asks for the server's versions up front instead, and its answer can be cached.

**The iframe is a trust boundary.** An MCP App runs in a sandbox whose default origin is typically one per conversation, so two apps in one chat can share an origin (chapter 36). `traffic` sends 2,000 messages to the host's listener, 307 of them bad. A host that acts on every message acts on all 307. Checking `event.origin` stops the chat message from an ad frame but lets 261 through, including 59 tool calls sent by another app in the same sandbox. Checking `event.source` against the iframe the host created stops those, leaving 202: messages from the right window that break the contract, such as unknown methods, `javascript:` links, display modes the view never declared, and messages that are not JSON-RPC at all. `contractOk` checks the `jsonrpc` field, the method against an allowlist, the link scheme and the declared modes, which leaves 0 with no good message refused. Checking the full JSON-RPC contract is challenge 1, and negotiating versions and extensions is challenge 2.

## The code

- [`PROTOCOLS`](agent-protocol-landscape.ts): which protocol connects which parties, what it carries, and how it negotiates
- [`VERSIONS`, `fleet`, `STRATEGIES`, `connect`](agent-protocol-landscape.ts): client and server pairs on mixed versions, with and without negotiation
- [`SANDBOX`, `traffic`](agent-protocol-landscape.ts): `postMessage` traffic from a view, another app in the same sandbox and an ad frame
- [`contractOk`, `HANDLERS`, `accepts`](agent-protocol-landscape.ts): origin, source window and contract checks on the host's listener

## Run it

```bash
npx tsx chapters/part-20/93-agent-protocol-landscape/demo.ts
npx vitest run 93-agent-protocol-landscape
```

<!-- demo-output:start -->
```text
MODEL: one support product that uses every layer: a chat app, an agent, its tools, a partner agent, and a refunds view from a tool
[1/3] Which protocol sits on which edge
protocol  between                         carries                                                     over                                        negotiates with
--------  ------------------------------  ----------------------------------------------------------  ------------------------------------------  ------------------------------------------------------------
AG-UI     agent and user-facing app       runs, messages, tool calls, state and interrupts as events  HTTP and SSE, or a binary encoding          unknown events dropped, agent capabilities
MCP       agent and its tools and data    tools, resources and prompts                                JSON-RPC 2.0 over stdio or streamable HTTP  protocol version per request, extensions in capabilities
MCP Apps  a tool and the user, as a view  an HTML view in a sandboxed iframe                          JSON-RPC 2.0 over postMessage               the io.modelcontextprotocol/ui extension, then ui/initialize
A2A       agent and another agent         tasks and messages                                          JSON-RPC 2.0, gRPC or HTTP+JSON/REST        an Agent Card at /.well-known/agent-card.json
A2UI      agent and UI, as data           declarative components from the host's catalog              streamed JSON                               the components the host registered
[2/3] 1,000 client and server pairs on mixed protocol versions
client                                    full features  works, text instead of the app view  fails with a clear error  fails silently or shows nothing  round trips
----------------------------------------  -------------  -----------------------------------  ------------------------  -------------------------------  -----------
send the newest version, assume features  424            0                                    0                         576                              1000
negotiate version and extensions          725            151                                  124                       0                                1487
[3/3] 2,000 postMessage events reach the host's listener
kind of bad message                             count  accept every message  check the origin  check the source window  check the source window and the contract
----------------------------------------------  -----  --------------------  ----------------  -----------------------  ----------------------------------------
tool call from another app in the same sandbox  59     59                    59                0                        0
unknown method from the app                     48     48                    48                48                       0
javascript: link from the app                   47     47                    47                47                       0
chat message from an ad frame                   46     46                    0                 0                        0
not JSON-RPC, from the app                      56     56                    56                56                       0
undeclared display mode from the app            51     51                    51                51                       0
handler                                   bad messages acted on  good messages refused
----------------------------------------  ---------------------  ---------------------
accept every message                      307 of 307             0
check the origin                          261 of 307             0
check the source window                   202 of 307             0
check the source window and the contract  0 of 307               0

RESULT: sending the newest version and assuming features works fully for 424 of 1,000 pairs and fails silently or shows nothing for 576; negotiating works for 876 (151 with a text fallback for the app view), fails clearly for 124, and costs 487 extra round trips.
        a host that acts on every message acts on all 307 bad ones; checking the origin still lets 261 through, 59 of them from another app that shares the sandbox origin; checking the source window leaves 202, and adding the contract check leaves 0, with 0 good messages refused.
```
<!-- demo-output:end -->

## Trade-offs

Supporting several protocol versions on a server lets old clients keep working, but every version is code you test and keep secure; publish which versions you support and drop them on a schedule. A text fallback keeps a pair working without the UI extension, but the user loses the view the tool author designed, so make the text result complete on its own. A dedicated sandbox origin per app stops apps in one conversation from sharing an origin, at the cost of a domain per app and the host configuration that comes with it. An allowlist of methods blocks new features until the host learns them, which is the point: an unknown method from a view is a question the host has not answered yet. Wrapping every protocol behind one internal interface hides their differences, but they differ for real reasons (who is trusted, who starts the conversation), so keep an adapter per edge instead of one abstraction over all of them.

**Model limits:** versions are three date strings and extensions are one flag, pairs negotiate once rather than per request, the traffic has six kinds of bad message at a fixed rate, the source-window check is a label rather than a real `MessageEventSource`, and the model does not simulate the sandbox proxy's own forwarding rules or its Content Security Policy.

## How it's done in production

- [AG-UI: MCP, A2A and AG-UI](https://docs.ag-ui.com/agentic-protocols): how the three protocols divide the work
- [MCP specification 2026-07-28: versioning and compatibility](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning): per-request versions, `UnsupportedProtocolVersionError` and extension negotiation
- [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview) and [specification](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx): the sandbox proxy, `ui/initialize` and the `ui/*` methods
- [A2A specification](https://a2a-protocol.org/latest/specification/): Agent Cards, tasks and streaming
- [A2UI](https://a2ui.org/): declarative UI from agents rendered with the host's components
- [MDN: window.postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage) and [the iframe element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe): checking `origin` and `source`, and the `sandbox` attribute

## Interview angle

1. Which protocol would you use between an agent and your app, its tools, and another agent? *Hint:* AG-UI to the app, MCP to tools, A2A to other agents; MCP Apps and A2UI carry UI. *Follow-up:* Where does generative UI fit in that picture?
2. How does MCP negotiate versions? *Hint:* Every request names its version; an unsupported one gets an error listing the supported versions and the client retries. *Follow-up:* What does that cost, and how does `server/discover` help?
3. What should happen when only one side supports an extension? *Hint:* Fall back to core behaviour or reject clearly; here 151 pairs showed text instead of the app view. *Follow-up:* How do you make the fallback useful?
4. Why is checking `event.origin` not enough for an MCP App? *Hint:* Apps in one conversation can share a sandbox origin, so another app's messages pass: 59 of its tool calls got through. *Follow-up:* What does checking `event.source` add?
5. What should a host validate in a view's message? *Hint:* JSON-RPC shape, an allowlist of methods, initialization order, link schemes and declared display modes. *Follow-up:* What do you do with a message that fails?
6. How would you design a host that renders MCP Apps? *Hint:* A sandbox proxy on another origin, CSP from the app's metadata, one validated message channel per view. *Follow-up:* What does a dedicated origin per app buy you?
7. Should you hide every agent protocol behind one internal interface? *Hint:* No: they differ in who is trusted and who starts, so use an adapter per edge. *Follow-up:* What would you share between the adapters?
8. How do you keep up with specs that change every few months? *Hint:* Negotiate instead of assuming, support a published window of versions, and test against each. *Follow-up:* How would you tell users a version is going away?

## Red flags

- Sending the newest protocol version and assuming the other side supports everything
- A `message` listener that checks only `event.origin`, or nothing
- Acting on any method a view sends, including ones the host never offered
- Opening links from a view without checking the scheme
- One abstraction over every agent protocol that erases who is trusted

## Challenges

1. **`validateMessage`**: check a view's `postMessage` against the JSON-RPC contract and return what is wrong: the object shape, `jsonrpc`, the `id`, responses with exactly one of `result` or `error`, the method allowlist, only the handshake and `ping` before initialization, `ui/initialize` as a request, and the rules for sizes, links, display modes and tool calls.
2. **`negotiate`**: pick the highest protocol version both sides support, or fail naming the server's versions, and keep each extension only when both sides support it with compatible settings, intersecting list settings and reporting the dropped extensions.

```bash
npx vitest run --config vitest.challenges.config.ts 93-agent-protocol-landscape
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-20/93-agent-protocol-landscape).

## Go further

- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): origins, `sandbox` and message channels
- [Chapter 71](../../part-16/71-plugin-and-extension-architecture/) (plugin and extension architecture): capability negotiation and versioned host APIs
- [Chapter 88](../88-ag-ui-event-protocol/) (AG-UI event protocol): the agent-to-app edge in detail
- [Chapter 90](../90-generative-ui/) (generative UI): catalog rendering versus sandboxed HTML
