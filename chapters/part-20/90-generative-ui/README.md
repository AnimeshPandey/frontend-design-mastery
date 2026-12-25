# 90 · Generative UI

> Level: L5 · Part 20 · Builds on: 89, 68, 22

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/90-generative-ui/). Bug cases on this topic: [Streaming Agent UI Panels (Generative UI)](https://frontendcasebook.com/a2ui-streaming-panels/), [Tool Schemas the UI Can Render](https://frontendcasebook.com/tool-schema-validation-zod/), [Structured Output for UI Generation](https://frontendcasebook.com/structured-output-json/), [Diff Review Before Merge (Copilot Pattern)](https://frontendcasebook.com/ai-suggestion-diff-review/).
<!-- casebook:end -->

## The problem

A support agent answers with a card instead of a paragraph: the order, how late it is, a chart, a tracking link, a photo, and a Refund button. That is generative UI: the model decides what interface to show. The first version asks the model for HTML and sets it as `innerHTML`. It looks great until the model, or a web page the model read, puts an `onerror` attribute or a `javascript:` link in the output: in this chapter's 400 replies, 16 run attacker code. The second version asks for a JSON tree and maps each node to a component, copying its props onto the element. Now an unknown component or a number sent as `"3 days"` crashes the whole reply (46 of 400 go blank), and a `javascript:` link or an `onclick` prop still runs code in 11. Whatever the model writes, the app still owns what renders: its components, its styles, its security model.

## How it works

![Diagram: agent UI tree, then catalog check, then props schema](diagram.svg)

`CATALOG` is the app's list of components the agent may use (`Card`, `Text`, `Metric`, `Chart`, `List`, `Link`, `Image`, `Button` and a `Stack`), each with a props schema: kind, whether it is required, and a maximum length or size. URLs must be `https:`; a button's `action` is one of a fixed set, never code. `agentReply` builds 400 support cards and injects faults at illustrative rates: an unknown component, a wrong prop type, missing alt text, a `javascript:` link, markup in text, an event-handler prop, and a 5,000-item list. 73 replies have at least one.

**Four renderers.** `renderInnerHtml` is the HTML approach: nothing is escaped, so markup in text and handler attributes execute (`executable` detects them). `renderSpread` maps nodes to components and copies every prop onto the element: text is escaped, but an unknown component throws, a string where `Metric` expects a number throws, and unknown props such as `onclick` become live attributes. `renderCatalog` validates each node with `validate` before rendering it: the component must be in the catalog, every prop must match its schema, and props the schema does not list are stripped with a warning. It renders only through the app's own templates, which escape every value (chapter 22), and enforces `LIMITS` on depth and node count, while each list's maximum size stops one reply producing 5,020 elements.

**Where to fail.** The catalog renderer has two modes. Rejecting the whole message on any error is simple and safe, but 66 of 400 replies are replaced by an error. Falling back per node keeps all 400: each invalid node becomes a plain-text fallback (71 nodes in total), and the rest of the card renders. The fault table in the demo shows the difference one fault at a time: an unknown component blanks the reply in the props-copying renderer, replaces it with an error in reject mode, and costs one node in per-node mode.

**Retrying with the errors.** The third comparison asks whether the app should send the validation errors back to the model and ask again before it falls back. `retryRun` takes the 66 replies that fail validation and assumes a model call takes 2 s and a retry fixes each reported mistake 80% of the time (`CALL_MS` and `REPAIR`, model assumptions), while a `javascript:` link comes back on every retry, because the page that injected it is still in the model's context (`INJECTED`). One retry costs 66 more model calls, makes those 66 people wait 4 s instead of 2, and cuts the fallback nodes from 71 to 26; rejecting after one retry still loses 24 replies. Three retries leave 8 fallbacks, exactly the 8 injected links, and each of those replies waits the full 8 s and spends 3 extra calls for nothing. Showing the fallback at once and retrying behind it ends at the same 8 fallbacks with every card on screen within 2 s, but 59 cards change after the person has started reading them. A2UI's `updateComponents` message replaces a component whose id already exists, so a repaired node can be sent on its own ([A2UI: messages](https://a2ui.org/concepts/messages/)).

**Published approaches split the same way.** A2UI streams declarative JSON that a host renders with components from its own catalog, never executable code. MCP Apps go the other way: the server returns a full HTML page that the host renders in a sandboxed iframe and talks to over `postMessage` (chapter 93). Open-JSON-UI, an open standardization of OpenAI's internal declarative schema, is another. AG-UI is not a generative UI specification: it is the event stream these specifications ride on, for example as a tool call whose arguments are the tree (chapter 89). Validating props against a JSON Schema subset is challenge 1; assembling a tree that streams in as a flat list of components, with placeholders for children that have not arrived, is challenge 2.

## The code

- [`CATALOG`, `LIMITS`](generative-ui.ts): the components the agent may use, their props schemas, and size limits
- [`FAULTS`, `agentReply`](generative-ui.ts): 400 support cards with illustrative fault rates
- [`renderInnerHtml`, `renderSpread`](generative-ui.ts): raw HTML, and props copied onto elements
- [`validate`, `renderCatalog`](generative-ui.ts): catalog and schema checks, rejecting the message or falling back per node
- [`RETRIES`, `retryRun`](generative-ui.ts): sending the errors back to the model, counted in model calls, waits and fallbacks left
- [`esc`, `executable`, `missingAlt`, `elements`](generative-ui.ts): escaping, and checks on the rendered HTML

## Run it

```bash
npx tsx chapters/part-20/90-generative-ui/demo.ts
npx vitest run 90-generative-ui
```

<!-- demo-output:start -->
```text
MODEL: 400 agent replies, each a support card built from a component catalog; 73 have at least one fault (illustrative rates)
[1/3] Four ways to render the same replies
renderer                                replies shown  replies lost  replies that run attacker code  nodes shown as fallback  largest reply (elements)
--------------------------------------  -------------  ------------  ------------------------------  -----------------------  ------------------------
agent writes HTML, app sets innerHTML   400            0             16                              0                        5,020
JSON tree, props copied onto elements   354            46            11                              0                        5,020
catalog and schema, reject the message  334            66            0                               0                        19
catalog and schema, fall back per node  400            0             0                               71                       20
[2/3] One fault at a time
fault               innerHTML              props copied                              catalog, reject                catalog, per node
------------------  ---------------------  ----------------------------------------  -----------------------------  -----------------------------
unknown component   renders                blank: no component named Map             replaced by an error           1 node shown as fallback
wrong prop type     renders                blank: p.value.toFixed is not a function  replaced by an error           1 node shown as fallback
missing alt text    image has no alt text  image has no alt text                     replaced by an error           1 node shown as fallback
javascript: link    runs attacker code     runs attacker code                        replaced by an error           1 node shown as fallback
markup in text      runs attacker code     markup escaped, shown as text             markup escaped, shown as text  markup escaped, shown as text
event handler prop  runs attacker code     runs attacker code                        stripped Button.onclick        stripped Button.onclick
oversized list      5,017 elements         5,017 elements                            replaced by an error           1 node shown as fallback
[3/3] Retrying the 66 replies that fail validation, with the errors in the prompt (2 s a call, 80% of mistakes fixed per retry; 8 carry an injected link)
what the app does                                 model calls  replies lost  nodes left as fallback  replies kept waiting for a retry  slowest wait for the card (s)  cards redrawn after showing
------------------------------------------------  -----------  ------------  ----------------------  --------------------------------  -----------------------------  ---------------------------
reject the message                                400          66            0                       0                                 2                              0
fall back per node                                400          0             71                      0                                 2                              0
retry once with the errors, then reject           466          24            0                       66                                4                              0
retry once with the errors, then fall back        466          0             26                      66                                4                              0
retry up to 3 times, then fall back               502          0             8                       66                                8                              0
fall back at once, retry up to 3 times behind it  502          0             8                       0                                 2                              59

RESULT: setting the agent's HTML as innerHTML shows all 400 replies, and 16 of them run attacker code; copying props onto elements loses 46 replies to a crash and still runs attacker code in 11.
        a component catalog with a props schema runs no attacker code; rejecting the whole message loses 66 replies, while falling back per node shows all 400 with 71 nodes replaced by a plain fallback.
        retrying once with the errors costs 66 more model calls and makes 66 people wait 4 s, cutting fallbacks from 71 to 26; three retries leave 8 after up to 8 s, because the 8 injected links come back every time; retrying behind a fallback keeps every wait at 2 s but redraws 59 cards.
```
<!-- demo-output:end -->

## Trade-offs

A catalog limits what the agent can express: no component, no UI. That is the point, but it means designers and engineers must grow the catalog, and the model must be told what is in it (in the prompt, or in a tool's description and schema). Schema-constrained generation, where the model provider constrains finished output to a JSON Schema (refusals and cut-off replies aside), removes most type errors but not unsafe values: a valid `https:` URL can still point somewhere hostile, and valid text can still be a prompt-injection payload (chapter 92). Per-node fallback keeps answers useful but can hide a model regression; log every fallback and alert on its rate (chapter 94). Sandboxed iframes allow anything the server can build, at the cost of a second document, slower start, a `postMessage` contract to maintain, and styling that matches the host only through theme variables the host chooses to pass.

Retrying pays for honest mistakes and never for injection. One retry removed most fallbacks (71 to 26) for 66 more calls, but every failing reply waited a whole extra generation, and in the three-retry row 24 of the 102 extra calls went to the 8 injected links, which no retry fixed. Never retry a security error such as an unsafe URL: fall back and log it. Bound the other retries by the wait people will accept, since each adds a full generation, and if waiting costs more than a card changing under the reader, show the fallback first and repair it in the background, reserving the space the repaired node needs.

**Model limits:** fault rates are illustrative, the HTML detector is a regular expression rather than a browser parse and counts a `javascript:` link or `onclick` as running code although both need a click, renderers produce strings rather than DOM, there are no data bindings or user actions flowing back to the agent, every reply is one card, and layout cost is approximated by element count; the retry comparison gives every call the same 2 s, fixes each mistake independently with the same chance and adds no new ones, always brings an injected link back, ignores rate limits and token cost, and counts a redrawn card once however many nodes change.

## How it's done in production

- [AG-UI: generative UI specifications](https://docs.ag-ui.com/concepts/generative-ui-specs): A2UI, Open-JSON-UI and MCP-UI, and why AG-UI is the transport rather than one of them
- [A2UI](https://a2ui.org/): declarative JSON rendered with the host's own registered components, never executable code
- [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview): server-provided HTML in a sandboxed iframe, talking to the host over `postMessage`
- [JSON Schema 2020-12: validation](https://json-schema.org/draft/2020-12/json-schema-validation) and [core](https://json-schema.org/draft/2020-12/json-schema-core#section-10.3) (`properties`, `items`, `additionalProperties`): the keywords challenge 1 implements a subset of
- [MDN: innerHTML security considerations](https://developer.mozilla.org/en-US/docs/Web/API/Element/innerHTML) and [OWASP: cross-site scripting prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html): why model output is untrusted input

## Interview angle

1. Why not set the model's HTML as `innerHTML`? *Hint:* Model output is untrusted: here 16 of 400 replies ran attacker code. *Follow-up:* Would a sanitiser be enough?
2. What goes wrong when you map JSON to components and spread the props? *Hint:* Unknown components and wrong types crash the reply (46 of 400), and unknown props become live attributes. *Follow-up:* How does schema validation change that?
3. Reject the reply or degrade it? *Hint:* Rejecting lost 66 of 400 replies; falling back per node lost none and replaced 71 nodes with plain text. *Follow-up:* How do you notice the model getting worse if fallbacks hide it?
4. Should the app send the validation errors back to the model and ask again? *Hint:* One retry cut the fallback nodes to 26, but cost 66 extra model calls and made those 66 people wait 4 s instead of 2. *Follow-up:* How would you repair a card without making anyone wait?
5. Why did three retries still leave 8 fallbacks? *Hint:* All 8 were `javascript:` links injected by a page the model read; that page is still in the context, so each reply waited 8 s and spent 3 extra calls for nothing. *Follow-up:* Which validation errors would you never retry?
6. What belongs in a props schema? *Hint:* Types, required props such as an image's alt text, enums for actions, `https:`-only URLs, maximum lengths and list sizes, and no extra props. *Follow-up:* How do you version the catalog when the agent and the app deploy separately (chapter 49)?
7. How do you render a UI that streams in? *Hint:* Send components as a flat list with ids, render what has arrived, and show placeholders for children still to come. *Follow-up:* How do you avoid layout shift as placeholders fill in?
8. How do A2UI and MCP Apps differ? *Hint:* A2UI is declarative JSON rendered with the host's components; MCP Apps are server-built HTML in a sandboxed iframe. *Follow-up:* Which would you pick for a bank, and which for a third-party plugin store?

## Red flags

- `innerHTML` with model output, even "trusted" model output
- A component map with no allowlist and props spread onto elements
- Button actions or links whose value is code or an arbitrary URL
- One bad node blanking the whole answer
- No limits on depth, node count or list size

## Challenges

1. **`validateSchema`**: validate a value against a JSON Schema subset (`type` including `integer` and type lists, `enum`, `const`, `required`, `properties`, `additionalProperties` as `false` or a schema, `items`, `minItems`, `maxItems`, `minLength` and `maxLength` in code points, `pattern`, `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`), reporting each failure with its JSON Pointer path and keyword.
2. **`assemble`**: build the tree from a flat list of components that arrive in any order, a later message replacing an earlier one with the same id, with placeholders and a pending list for children not yet sent, and errors for cycles and for a component placed twice.

```bash
npx vitest run --config vitest.challenges.config.ts 90-generative-ui
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-20/90-generative-ui).

## Go further

- [Chapter 68](../../part-16/68-component-api-design/) (component API design): designing the components the catalog exposes
- [Chapter 22](../../part-05/22-xss-safe-html/) (XSS-safe HTML): escaping and sanitising
- [Chapter 89](../89-tool-calls-and-human-in-the-loop/) (tool calls and human in the loop): tool calls as the carrier for generated UI
- [Chapter 93](../93-agent-protocol-landscape/) (the agent protocol landscape): MCP Apps and the iframe contract
