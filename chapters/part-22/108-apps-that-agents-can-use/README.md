# 108 · Apps That Agents Can Use

> Level: L5 · Part 22 · Builds on: 21, 93, 89

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/108-apps-that-agents-can-use/).
<!-- casebook:end -->

## The problem

A project-management app has 80 actions: create, assign, move, label, search, delete. Customers now send agents to use it: a browser agent that clicks through the UI for them, an assistant that files issues from a chat, a vendor's bot that syncs boards overnight. The app was built for people, and it showed:

- **Agents that read the accessibility tree got stuck on unnamed controls.** 15% of controls were icon buttons and inputs without an accessible name. Agents completed 70.1% of tasks; with every control named, 99.6%.
- **Agents that worked from screenshots were slow and expensive.** They completed 97.1% of tasks, at 14.9 steps, 26,759 tokens and 66.9 s each.
- **The site trusted the User-Agent header.** All 2008 spoofed and replayed requests claiming to be a known agent got in.
- **When the team did expose actions as tools, it exposed all 80 of them.** Each step carried 9,600 tokens of schemas, the agent picked the wrong tool 116.4 times per 1,000 calls, and irreversible actions ran without asking.

Making an app usable by agents is chapter 21 (accessible patterns) for a new kind of user, chapter 89 (tool calls and the human in the loop) from the side that provides the tools, and chapter 93 (the agent protocols) from the app's side of the wire.

## How it works

![Diagram: named controls, then declared tools, then signed agents](diagram.svg)

**Name every control.** `drive` runs 1,000 tasks of 4-25 UI steps, four ways. An agent that reads the accessibility tree, for example through Playwright MCP, sees roles and names, not pixels. A button with only an icon is `button` with no name, and the agent guesses. Naming every control took completion from 70.1% to 99.6%. A screenshot agent, for example one using the computer use tool, does not need names but pays for vision: 97.1% at 66.9 s a task. The lab shows the tree an agent gets in all three engines: `button "Delete issue"` for the labelled button and a bare `button` for the other.

**Declare tools for the actions.** When the page declares its actions as tools with typed inputs, the agent calls `issue.assign` instead of finding a menu, clicking, typing and confirming: 100.0% of tasks in 2.5 steps and 6.3 s. The tools run the same code as the buttons, with the user's session and permissions, so nothing new is exposed to the network. WebMCP is the proposal for this in browsers; it is a draft and its names have changed more than once, most recently in December 2026, so they are kept in one table:

| WebMCP draft (W3C Web Machine Learning Community Group, December 2026) | What it does |
|---|---|
| `window.toolManager.registerTool({ name, execute, naturalLanguageProperties: { title, description, inputSchema, outputSchema, annotations } })` | declares a tool for the page; `execute` runs in the page with the user's session |
| `registerTool(tool, { signal })` | an `AbortSignal` removes the tool, for example when the view changes |
| `annotations: { readOnlyHint, consequentialHint, untrustedContentHint }` | tells the agent which tools only read, which have effects that matter, and which return content it should not trust |
| `document.modelContext.getTools()`, `tool.execute()` and the `toolchange` event | how script in the page or its frames lists and calls tools; the browser's own agent reads them another way |
| Permissions Policy `tools`, secure contexts, same origin unless both sides opt in | who can see a page's tools |

Earlier versions of the draft registered tools on `navigator.modelContext` and then `document.modelContext`, which is why the lab checks both as well as `window.toolManager`. Outside the browser, the same declarations become an MCP server for the app's API.

**Declare only what this user may do here.** `expose` declares four sets of tools for the same tasks:

- **every action** costs 9,600 tokens of schemas on every step, picks the wrong tool 116.4 times per 1,000 calls, and offers actions the user may not take, refused 202 times per 1,000 tasks;
- **the actions this user may call** cost 5,400 tokens and 65.0 wrong calls;
- **the actions this user may call in this view** cost 1,080 tokens and 13.6 wrong calls;
- **marking irreversible tools consequential** lets the agent ask before running them: 109 per 1,000 tasks ran without asking before, 0 after.

The server still checks every call; the declaration is for the agent's choices, not for security.

**Know which agent is calling.** `admits` checks 10,000 requests that claim to come from a known agent:

- **The User-Agent string** can be set by anyone: all 2008 spoofed and replayed requests got in.
- **Published IP ranges** let in 72 and blocked 1242 real agent requests, from agents running in places the list did not cover.
- **Web Bot Auth** has the agent sign each request with HTTP Message Signatures (RFC 9421). The `Signature-Agent` header gives the URL of the agent's key directory, such as `/.well-known/http-message-signatures-directory` on its domain, and the site verifies the signature with a key from it, such as an Ed25519 key. A signature over `@authority` alone, valid for 24 hours, let in 469 replays: the draft warns that it can be reused for any method and path until it expires.
- **A signature that also covers `@method` and `@path`, valid for 60 s,** let in 0 and blocked only the 826 requests from agents that do not sign yet.

A verified agent is still acting for someone. Which user, and with what authority, is the next chapter.

## The code

- [`tasks`, `DRIVE`, `drive`](apps-that-agents-can-use.ts): how an agent drives the app and how often it completes the task
- [`traffic`, `ADMIT`, `admits`, `admitting`](apps-that-agents-can-use.ts): what a site checks before trusting a request from an agent
- [`EXPOSE`, `expose`](apps-that-agents-can-use.ts): which actions to declare as tools
- [lab](apps-that-agents-can-use.lab.spec.ts): the accessibility tree an agent sees, and which agent and built-in AI APIs each engine exposes

## Run it

```bash
npx tsx chapters/part-22/108-apps-that-agents-can-use/demo.ts
npx vitest run 108-apps-that-agents-can-use
npx playwright test 108-apps-that-agents-can-use
```

<!-- demo-output:start -->
```text
MODEL: a project-management app with 80 actions; agents complete tasks of 4-25 UI steps or 1-4 tool calls, retrying a failed step once
[1/3] 1,000 tasks, four ways for an agent to drive the app
how the agent drives the app                 tasks completed  steps per task  tokens per task  seconds per task
-------------------------------------------  ---------------  --------------  ---------------  ----------------
screenshots, clicks at coordinates           97.1%            14.9            26,759           66.9
accessibility tree, 15% of controls unnamed  70.1%            13.0            41,533           38.9
accessibility tree, every control named      99.6%            14.5            46,518           43.6
tools the page declares                      100.0%           2.5             3,527            6.3
[2/3] 10,000 requests claiming to come from a known agent: 15% spoof its User-Agent, 5% replay a signed request it sent
what the site checks                                      spoofed or replayed requests let in  real agent requests blocked
--------------------------------------------------------  -----------------------------------  ---------------------------
the agent's User-Agent string                             2008 of 2008                         0 of 7992
User-Agent and the vendor's published IP ranges           72 of 2008                           1242 of 7992
signature over @authority, valid 24 hours                 469 of 2008                          826 of 7992
signature over @authority, @method and @path, valid 60 s  0 of 2008                            826 of 7992
[3/3] Which actions the page declares as tools; each schema costs 120 tokens on every step; 20% of tasks need an action the user may not take, 10% an irreversible one
tools declared                                    schema tokens per step  wrong tool chosen, per 1,000 calls  calls refused for permission, per 1,000 tasks  irreversible actions run without asking, per 1,000 tasks
------------------------------------------------  ----------------------  ----------------------------------  ---------------------------------------------  --------------------------------------------------------
every action as a tool                            9,600                   116.4                               202                                            109
actions the user may call                         5,400                   65.0                                0                                              109
actions the user may call in this view            1,080                   13.6                                0                                              109
the same, irreversible ones marked consequential  1,080                   13.6                                0                                              0

RESULT: screenshot agents completed 97.1% of tasks; accessibility-tree agents completed 70.1% when 15% of controls had no name and 99.6% when all did; declared tools completed 100.0% in 2.5 steps and 6.3 s instead of 14.9 steps and 66.9 s
        trusting the User-Agent let in all 2008 spoofed and replayed requests; published IP ranges let in 72 but blocked 1242 real ones; a signature over @authority valid 24 hours let in 469 replays, and one also covering @method and @path for 60 s let in 0, blocking only the 826 agents that do not sign
        declaring every action cost 9,600 tokens a step and chose the wrong tool 116.4 times per 1,000 calls; the user's allowed actions in this view cost 1,080 and 13.6; marking irreversible tools consequential cut actions run without asking from 109 to 0 per 1,000 tasks
```
<!-- demo-output:end -->
## Trade-offs

Declared tools are faster and more reliable than driving the UI, but they are a second interface to keep in step with the first; generating both from one action registry keeps them aligned. Naming every control helps screen reader users as much as agents, and costs nothing at runtime. Narrow tool sets need the page to update its tools when the view or the user's permissions change. Signed requests need agents to sign: until most do, a site that requires signatures blocks real agents, so the draft has sites keep their existing checks alongside signatures during rollout. Short signature lifetimes need clocks that agree, to within a minute or so.

**Model limits:** each UI step's success rate, tokens and time are fixed per approach and illustrative; a failed step is retried once; wrong-tool rate grows linearly with the number of tools; replays reuse a captured signature after a random delay of up to 6 hours, on the same path 10% of the time; agents that do not sign are blocked by the signature checks rather than handled by a fallback.

## How it's done in production

- [WebMCP](https://webmachinelearning.github.io/webmcp/) and [its explainer repository](https://github.com/webmachinelearning/webmcp): the draft API for pages to declare tools to agents in the browser
- [HTTP Message Signatures for automated traffic](https://datatracker.ietf.org/doc/draft-ietf-webbotauth-httpsig-protocol/) and [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421.html): how agents sign requests, and the signature format
- [Cloudflare: Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/): verifying signed agents in practice, including the older `Signature-Agent` form it expects
- [Playwright MCP](https://github.com/microsoft/playwright-mcp): an MCP server that lets an agent drive pages through the accessibility tree
- [Anthropic: computer use tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool): a tool that lets Claude drive a desktop through screenshots, clicks and typing
- [Chrome: built-in AI APIs](https://developer.chrome.com/docs/ai/built-in-apis): which on-device model APIs are stable and which are still in trials
- [MDN: accessibility tree](https://developer.mozilla.org/en-US/docs/Glossary/Accessibility_tree) and [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/): roles and names, which is what tree-reading agents see

## Interview angle

1. How would you make an existing app usable by browser agents? *Hint:* Name every control first: completion went from 70.1% to 99.6% for tree-reading agents. *Follow-up:* How would you find unnamed controls in CI?
2. Why declare tools when agents can already click? *Hint:* 2.5 steps and 6.3 s a task instead of 14.9 steps and 66.9 s. *Follow-up:* How do you keep the tools and the buttons from drifting apart?
3. Which actions should a page declare as tools? *Hint:* Those this user may call in this view: 1,080 tokens of schemas instead of 9,600, and 13.6 wrong calls per 1,000 instead of 116.4. *Follow-up:* What happens to the tool list when the user opens another view?
4. Is hiding a tool from the agent a security control? *Hint:* No: the server checks every call; the declaration only shapes the agent's choices. *Follow-up:* Where does the permission check live?
5. How do you know a request really comes from a given agent? *Hint:* A signature verified against the agent's published key, not the User-Agent, which let in all 2008 spoofed and replayed requests. *Follow-up:* What does the site fetch, and how often?
6. What should an agent's signature cover? *Hint:* `@authority`, `@method`, `@path` and `Signature-Agent`, with a short lifetime: 469 replays got in with `@authority` alone for 24 hours, 0 with both. *Follow-up:* What about the request body?
7. How should a page mark tools with effects the user cares about? *Hint:* `consequentialHint`, so the agent asks first: 109 to 0 per 1,000 tasks. *Follow-up:* Who decides what counts as consequential?
8. What does WebMCP add over an MCP server for your API? *Hint:* Tools run in the page with the user's session and current view, so no new credentials or endpoints. *Follow-up:* When would you still ship the MCP server?

## Red flags

- Icon buttons and inputs without accessible names
- Trusting the User-Agent header to identify an agent
- Signatures that cover only the host, or stay valid for a day
- Every action declared as a tool on every page
- Tools offered to users who may not call them
- Irreversible tools that do not say so
- A second set of endpoints for agents with its own permission checks

## Challenges

1. **`toolsFromActions`**: turn an action registry into tool declarations for one user and one view. Keep actions whose permission the user has and whose views include the view or `"*"` (all actions when no view is given). The name is the action id with each run of characters outside letters, digits, `_`, `.` and `-` replaced by `_`, cut to 128 characters. The input schema is an object with one property per parameter (its `type`, and `enum` and `description` when given), `required` only when some parameter is required, and no additional properties. `readOnlyHint` is true for reads and `consequentialHint` for irreversible actions. Sort by name and throw an error naming any name that appears twice.
2. **`verifyAgent`**: verify a request signed in the Web Bot Auth style. Fail, in this order, with `unsigned` (a missing `Signature-Input`, `Signature` or `Signature-Agent` header), `wrong tag` (not `web-bot-auth`), `not yet valid` (before `created`), `expired` (at or after `expires`), `lifetime over 24 hours`, `authority not covered` (neither `@authority` nor `@target-uri`), `signature-agent not covered`, `unknown agent`, `unknown key` and `bad signature`. Accept `Signature-Agent` as a dictionary entry with the signature's label or as a bare quoted URL. Build the signature base as one line per covered component, `"name": value`, then `"@signature-params": ` and the inner list with its parameters, joined by newlines, and pass it to the `verify` function with the signature and the key from the directory.

```bash
npx vitest run --config vitest.challenges.config.ts 108-apps-that-agents-can-use
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-22/108-apps-that-agents-can-use).

## Go further

- [Chapter 21](../../part-04/21-accessible-patterns/) (accessible patterns): names, roles and states, which agents read too
- [Chapter 89](../../part-20/89-tool-calls-and-human-in-the-loop/) (tool calls and the human in the loop): the same tools seen from the agent's side, and asking before acting
- [Chapter 93](../../part-20/93-agent-protocol-landscape/) (the agent protocol landscape): MCP, A2A and AG-UI, where a page's tools fit
- [Chapter 109](../109-delegated-authority-for-agents/) (delegated authority for agents): which user an agent acts for, and with what
