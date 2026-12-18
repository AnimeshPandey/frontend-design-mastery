# 90 · Generative UI

> Level: L5 · Part 20 · Builds on: 89, 68, 22

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/90-generative-ui/). Bug cases on this topic: [Streaming Agent UI Panels (Generative UI)](https://frontendcasebook.com/a2ui-streaming-panels/), [Tool Schemas the UI Can Render](https://frontendcasebook.com/tool-schema-validation-zod/), [Structured Output for UI Generation](https://frontendcasebook.com/structured-output-json/), [JSON Schema → Form Fields (Structured Output)](https://frontendcasebook.com/structured-output-form-fill/).
<!-- casebook:end -->

## The problem

A support agent answers with a card instead of a paragraph: the order, how late it is, a chart, a tracking link, a photo, and a Refund button. That is generative UI: the model decides what interface to show. The first version asks the model for HTML and sets it as `innerHTML`. It looks great until the model, or a web page the model read, puts an `onerror` attribute or a `javascript:` link in the output: in this chapter's 400 replies, 16 run attacker code. The second version asks for a JSON tree and maps each node to a component, copying its props onto the element. Now an unknown component or a number sent as `"3 days"` crashes the whole reply (46 of 400 go blank), and an `onclick` prop still runs code in 11. Whatever the model writes, the app still owns what renders: its components, its styles, its security model.

## How it works

![Diagram](diagram.svg)

`CATALOG` is the app's list of components the agent may use (`Card`, `Text`, `Metric`, `Chart`, `List`, `Link`, `Image`, `Button` and a `Stack`), each with a props schema: kind, whether it is required, and a maximum length or size. URLs must be `https:`; a button's `action` is one of a fixed set, never code. `agentReply` builds 400 support cards and injects faults at illustrative rates: an unknown component, a wrong prop type, missing alt text, a `javascript:` link, markup in text, an event-handler prop, and a 5,000-item list. 73 replies have at least one.

**Four renderers.** `renderInnerHtml` is the HTML approach: nothing is escaped, so markup in text and handler attributes execute (`executable` detects them). `renderSpread` maps nodes to components and copies every prop onto the element: text is escaped, but an unknown component throws, a string where `Metric` expects a number throws, and unknown props such as `onclick` become live attributes. `renderCatalog` validates each node with `validate` before rendering it: the component must be in the catalog, every prop must match its schema, and props the schema does not list are stripped with a warning. It renders only through the app's own templates, which escape every value (chapter 22), and enforces `LIMITS` on depth and node count so one reply cannot produce 5,020 elements.

**Where to fail.** The catalog renderer has two modes. Rejecting the whole message on any error is simple and safe, but 66 of 400 replies are replaced by an error. Falling back per node keeps all 400: each invalid node becomes a plain-text fallback (71 nodes in total), and the rest of the card renders. The fault table in the demo shows the difference one fault at a time: an unknown component blanks the reply in the props-copying renderer, replaces it with an error in reject mode, and costs one node in per-node mode.

**Published approaches split the same way.** A2UI streams declarative JSON that a host renders with components from its own catalog, never executable code. MCP Apps go the other way: the server returns a full HTML page that the host renders in a sandboxed iframe and talks to over `postMessage` (chapter 93). OpenAI's Open-JSON-UI is another declarative schema. AG-UI is not a generative UI specification: it is the event stream these specifications ride on, for example as a tool call whose arguments are the tree (chapter 89). Validating props against a JSON Schema subset is challenge 1; assembling a tree that streams in as a flat list of components, with placeholders for children that have not arrived, is challenge 2.

## The code

- [`CATALOG`, `LIMITS`](generative-ui.ts): the components the agent may use, their props schemas, and size limits
- [`FAULTS`, `agentReply`](generative-ui.ts): 400 support cards with illustrative fault rates
- [`renderInnerHtml`, `renderSpread`](generative-ui.ts): raw HTML, and props copied onto elements
- [`validate`, `renderCatalog`](generative-ui.ts): catalog and schema checks, rejecting the message or falling back per node
- [`esc`, `executable`, `missingAlt`, `elements`](generative-ui.ts): escaping, and checks on the rendered HTML

## Run it

```bash
npx tsx chapters/part-20/90-generative-ui/demo.ts
npx vitest run 90-generative-ui
```

<!-- demo-output:start -->
```text
MODEL: 400 agent replies, each a support card built from a component catalog; 73 have at least one fault (illustrative rates)
[1/2] Four ways to render the same replies
renderer                                replies shown  replies lost  replies that run attacker code  nodes shown as fallback  largest reply (elements)
--------------------------------------  -------------  ------------  ------------------------------  -----------------------  ------------------------
agent writes HTML, app sets innerHTML   400            0             16                              0                        5,020
JSON tree, props copied onto elements   354            46            11                              0                        5,020
catalog and schema, reject the message  334            66            0                               0                        19
catalog and schema, fall back per node  400            0             0                               71                       20
[2/2] One fault at a time
fault               innerHTML              props copied                              catalog, reject                catalog, per node
------------------  ---------------------  ----------------------------------------  -----------------------------  -----------------------------
unknown component   renders                blank: no component named Map             replaced by an error           1 node shown as fallback
wrong prop type     renders                blank: p.value.toFixed is not a function  replaced by an error           1 node shown as fallback
missing alt text    image has no alt text  image has no alt text                     replaced by an error           1 node shown as fallback
javascript: link    runs attacker code     runs attacker code                        replaced by an error           1 node shown as fallback
markup in text      runs attacker code     markup escaped, shown as text             markup escaped, shown as text  markup escaped, shown as text
event handler prop  runs attacker code     runs attacker code                        stripped Button.onclick        stripped Button.onclick
oversized list      5,017 elements         5,017 elements                            replaced by an error           1 node shown as fallback

RESULT: setting the agent's HTML as innerHTML shows all 400 replies, and 16 of them run attacker code; copying props onto elements loses 46 replies to a crash and still runs attacker code in 11.
        a component catalog with a props schema runs no attacker code; rejecting the whole message loses 66 replies, while falling back per node shows all 400 with 71 nodes replaced by a plain fallback.
```
<!-- demo-output:end -->

## Trade-offs

A catalog limits what the agent can express: no component, no UI. That is the point, but it means designers and engineers must grow the catalog, and the model must be told what is in it (usually in the tool or schema description). Schema-constrained generation, where the model provider guarantees the output matches a JSON Schema, removes most type errors but not unsafe values: a valid `https:` URL can still point somewhere hostile, and valid text can still be a prompt-injection payload (chapter 92). Per-node fallback keeps answers useful but can hide a model regression; log every fallback and alert on its rate (chapter 94). Sandboxed iframes allow anything the server can build, at the cost of a second document, slower start, a `postMessage` contract to maintain, and styling that does not match the host.

**Model limits:** fault rates are illustrative, the HTML detector is a regular expression rather than a browser parse, renderers produce strings rather than DOM, there are no data bindings or user actions flowing back to the agent, every reply is one card, and layout cost is approximated by element count.

## How it's done in production

- [AG-UI: generative UI specifications](https://docs.ag-ui.com/concepts/generative-ui-specs): A2UI, Open-JSON-UI and MCP-UI, and why AG-UI is the transport rather than one of them
- [A2UI](https://a2ui.org/): declarative JSON rendered with the host's own registered components, never executable code
- [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview): server-provided HTML in a sandboxed iframe, talking to the host over `postMessage`
- [JSON Schema 2020-12: validation](https://json-schema.org/draft/2020-12/json-schema-validation): the keywords challenge 1 implements a subset of
- [MDN: innerHTML security considerations](https://developer.mozilla.org/en-US/docs/Web/API/Element/innerHTML) and [OWASP: cross-site scripting prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html): why model output is untrusted input

## Interview angle

1. How would you let an agent render UI? *Hint:* A catalog of the app's own components and a props schema; the agent chooses components and data, the app renders them. *Follow-up:* When would you allow arbitrary HTML instead?
2. Why not set the model's HTML as `innerHTML`? *Hint:* Model output is untrusted: here 16 of 400 replies ran attacker code. *Follow-up:* Would a sanitiser be enough?
3. What goes wrong when you map JSON to components and spread the props? *Hint:* Unknown components and wrong types crash the reply (46 of 400), and unknown props become live attributes. *Follow-up:* How does schema validation change that?
4. Reject the reply or degrade it? *Hint:* Rejecting lost 66 of 400 replies; falling back per node lost none and replaced 71 nodes with plain text. *Follow-up:* How do you notice the model getting worse if fallbacks hide it?
5. What belongs in a props schema? *Hint:* Types, required props, enums for actions, `https:`-only URLs, maximum lengths and list sizes, and no extra props. *Follow-up:* How do you version the catalog when the agent and the app deploy separately (chapter 49)?
6. How do you render a UI that streams in? *Hint:* Send components as a flat list with ids, render what has arrived, and show placeholders for children still to come. *Follow-up:* How do you avoid layout shift as placeholders fill in?
7. How do A2UI and MCP Apps differ? *Hint:* A2UI is declarative JSON rendered with the host's components; MCP Apps are server-built HTML in a sandboxed iframe. *Follow-up:* Which would you pick for a bank, and which for a third-party plugin store?
8. Who is responsible for accessibility in generated UI? *Hint:* The app: required alt text and labels in the schema, accessible components in the catalog, and fallbacks that are readable text. *Follow-up:* How would you test it automatically?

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
