# 47 · API Styles and BFF

> Level: L5 · Part 13 · Builds on: 06, 07

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/47-api-styles-and-bff/). Bug cases on this topic: [GraphQL Overfetch in the Browser](https://frontendcasebook.com/graphql-overfetch/).
<!-- casebook:end -->

## The problem

An order page needs five kinds of data: the order, its customer, its line items, its shipment and the product behind each line. With resource-shaped REST endpoints the client asks for the order, then for the customer, items and shipment it points to, then for each product the items point to: 7 requests over 3 round trips, 300 ms of latency at a 100 ms round trip before anything else, and 11,486 bytes because every endpoint returns every field. A GraphQL query asks for exactly the fields in one request, 1,395 bytes. A backend-for-frontend (BFF) endpoint built for this screen returns a ready-to-render view model, 835 bytes. Behind either of the last two, a server that fetches each order's customer one at a time makes 51 backend calls for 50 orders, the N+1 problem; a batched loader makes 2.

## How it works

![Diagram](diagram.svg)

`ORDER_PAGE` lists each `Resource` with its fields and their sizes in bytes, the fields this screen `needed`, the resource it `dependsOn` for its ids, and how many `instances` the page shows. `depthOf` follows `dependsOn` to find how many sequential hops a resource sits from the start; products are 3. Payload sizes are measured by building the JSON and taking its length, plus a fixed `RESPONSE_OVERHEAD` per response for headers.

`restPlan` makes one request per resource instance (line items come as one list), returns all fields, and needs one round trip per dependency level, because the client cannot ask for a product until the items response names it (chapter 07). `graphqlPlan` sends one request for the needed fields plus the `id` and `__typename` that a normalized client cache asks for; the server walks the same dependencies, but over internal calls of `INTERNAL_MS` each. `bffPlan` returns `ORDER_VIEW`, a flat view model shaped for this one screen. `createLoader(batch)` collects every key requested before the microtask it queues runs and calls `batch` once; `resolveOrders(n, batching)` resolves n orders and their customers both ways and counts backend calls.

## The code

- [`ORDER_PAGE`, `ORDER_VIEW`, `depthOf`](api-styles-and-bff.ts)
- [`restPlan`, `graphqlPlan`, `bffPlan`](api-styles-and-bff.ts)
- [`createLoader`, `resolveOrders`](api-styles-and-bff.ts)

## Run it

```bash
npx tsx chapters/part-13/47-api-styles-and-bff/demo.ts
npx vitest run 47-api-styles-and-bff
```

<!-- demo-output:start -->
```text
MODEL: an order page needing 5 resource types (order, customer, lineItems, shipment, product), RTT 100 ms
[1/3] One screen, three API styles
style         requests  round trips  latency ms  bytes
------------  --------  -----------  ----------  -----
REST fan-out  7         3            300         11486
GraphQL       1         1            130         1395
BFF endpoint  1         1            130         835
[2/3] Resolving 50 orders and each order's customer on the server
resolver                     backend calls
---------------------------  -------------
one call per customer (N+1)  51
batched loader               2
[3/3] What the numbers mean
  REST pays round trips, GraphQL pays generic payload, a BFF pays an endpoint per screen; all three need batching behind them.

RESULT: REST 7 requests over 3 round trips (11486 B); GraphQL 1 request (1395 B); BFF 1 request (835 B).
        N+1: 51 backend calls for 50 orders, 2 with a batched loader.
```
<!-- demo-output:end -->

## Trade-offs

REST resources are simple to build, cache at every HTTP layer (chapter 06) and evolve per resource, but a screen that spans many resources pays round trips and over-fetching. GraphQL lets each screen pick its fields in one request and works well with normalized client caches, at the cost of a schema, a query layer that defeats plain HTTP caching for POSTed queries, and server work that must be batched and limited, since a client can ask for an expensive query. A BFF returns exactly what one screen needs and keeps view logic on the server, but every screen or client type gets an endpoint that someone has to own and version, and the frontend team now runs a service. Batching fixes N+1 for all of them, but a timed batch window adds latency and one slow key delays the whole batch.

**Model limits:** latency is round trips times a fixed RTT plus a fixed internal call cost, with no bandwidth, compression, HTTP/2 multiplexing or server processing time; field sizes are invented and the query text sent by GraphQL is not counted. The ranking is the lesson: round trips come from client-side dependency chains, payload comes from how generic the response is, and N+1 comes from resolving per item on the server.

## How it's done in production

- GraphQL, [Execution](https://graphql.org/learn/execution/) and [Performance](https://graphql.org/learn/performance/): resolvers, the N+1 problem and batching
- GraphQL spec, [Handling execution errors](https://spec.graphql.org/September2026/#sec-Handling-Execution-Errors): partial results, error paths and null propagation
- [DataLoader](https://github.com/graphql/dataloader): batching and caching keys collected in one tick
- Sam Newman, [Backends for frontends](https://samnewman.io/patterns/architectural/bff/): the BFF pattern and who should own it
- Microsoft Azure Architecture Center, [Backends for Frontends pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends): when to use it and the issues to consider
- IETF [RFC 9110, HTTP semantics](https://www.rfc-editor.org/rfc/rfc9110): methods and caching semantics that REST endpoints get for free

## Interview angle

1. An order page takes 7 REST requests over 3 round trips. How do you speed it up? *Hint:* The chain comes from ids the client must read before asking again; collapse it on the server with GraphQL or a BFF so the client pays 1 round trip and the server walks the dependencies over fast internal calls. *Follow-up:* Which of those options can still use the browser's HTTP cache?
2. When do you choose GraphQL over a BFF? *Hint:* GraphQL suits many screens and clients sharing one graph with per-screen field selection; a BFF suits a few screens or one client type that want a view model tailored to them. *Follow-up:* Who owns the BFF when three frontend teams use it?
3. What is the N+1 problem and how does batching fix it? *Hint:* Resolving a list then fetching a child per item costs n + 1 backend calls, 51 for 50 orders; a loader collects the keys asked for in one tick and fetches them in one call, 2 in total. *Follow-up:* What does a batch do when one key fails?
4. Why is the GraphQL payload larger than the BFF's in the demo? *Hint:* GraphQL returns a nested generic shape with ids and type names for client caches; the BFF returns flat, pre-formatted fields for one screen. *Follow-up:* When is that extra structure worth it?
5. How does GraphQL report a failure in one field? *Hint:* It returns partial data with that field set to null and an error entry with its path; if the field is non-null, the null propagates to the nearest nullable parent. *Follow-up:* How should the UI render a page with a null customer?
6. How do you keep REST caching benefits with GraphQL? *Hint:* Send persisted queries by hash over GET so CDNs and browsers can cache them, and set cache hints per type. *Follow-up:* What breaks when every query is unique?
7. How do you protect a GraphQL server from expensive queries? *Hint:* Limit depth and complexity, allow only persisted queries from first-party apps in production, and batch and deduplicate loads so cost grows with distinct keys, not items. *Follow-up:* How would you price a query before running it?
8. When is plain REST still the best choice? *Hint:* When resources map to screens, responses are cacheable and public, or clients are third parties who need a stable, simple contract. *Follow-up:* How do you avoid the waterfall then (chapter 07)?

## Red flags

- Client-side chains of requests where each waits for ids from the last
- Endpoints that return every field of a resource to every screen
- Resolvers that fetch children one item at a time
- A BFF with no owner, or one BFF shared by every client until it becomes a general API
- GraphQL queries with no depth or cost limit in production
- Treating a partial GraphQL response as a total failure, or ignoring its errors array

## Challenges

1. **`createBatcher`**: collect keys for `windowMs` on a `Clock`, deduplicate them, and send one batch per window; each `load(key)` resolves with its own value.
2. **`resolvePartial`**: run field resolvers, set a failed field to null and record `{ path, message }`; if a field listed in `required` fails, return `data: null` with the error.

```bash
npx vitest run --config vitest.challenges.config.ts 47-api-styles-and-bff
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-13/47-api-styles-and-bff).

## Go further

- [Chapter 06](../../part-02/06-http-cache-headers/) (HTTP cache headers): what REST responses get from the cache layers
- [Chapter 07](../../part-02/07-request-waterfalls/) (request waterfalls): the client-side chains this chapter moves to the server
- [Chapter 46](../46-query-cache-and-invalidation/) (query cache and invalidation): caching what any of these APIs return
- Roy Fielding, [REST APIs must be hypertext-driven](https://roy.gbiv.com/untangled/2008/rest-apis-must-be-hypertext-driven): what REST meant by its author
