# 174 · Retrieval That Respects Permissions

> Level: L5 · Part 29 · Builds on: 159, 167

## The problem

An assistant answers from a company's documents. Whatever retrieval puts in the prompt, the model can repeat, so the permission check has to happen before that point. Asking the model to keep quiet is not a control.

Three things go wrong even when a check exists. The search takes the nearest documents first and filters afterwards, so nothing readable survives. A cached answer built for someone with more access is served to someone with less. The index keeps a copy of permissions that the source has since changed.

## How it works

![Diagram: filter by what this user may read, then rank what is left, then confirm at the source before the model](diagram.svg)

`filterFirst` removes what the user may not read and then ranks. `scopeKey` turns a tenant and a set of groups into a cache key, so only people who may read the same documents share an answer. `confirm` looks up each final hit at the source and drops any that the source no longer allows.

The tenant and groups come from the session on the server. Nothing the model or the client sends may set them.

A cached answer never reaches `confirm`, because nothing is searched. So keep the ids each cached answer was built from, and either confirm them on every hit or remove the answer when a document or its permissions change. Challenge 2 builds the second.

## The code

[`retrieval-that-respects-permissions.ts`](retrieval-that-respects-permissions.ts) has the search, the cache and the final check. The vectors are two numbers long and made up, so the ranking is easy to follow.

## Run it

```bash
npx tsx chapters/part-29/174-retrieval-that-respects-permissions/demo.ts
npx vitest run chapters/part-29/174-retrieval-that-respects-permissions
```

<!-- demo-output:start -->
```text
an acme staff member asks about pay and time off
what the system does      documents used   outcome    
------------------------  ---------------  -----------
rank, then filter, top 3  (nothing)        MISSES BOTH
filter, then rank, top 3  holidays, leave  right      
cache keyed by question   salaries         LEAK       
cache keyed by scope too  holidays         right      
index copy is stale       holidays, leave  LEAK       
confirmed at the source   leave            right      

RESULT: 3 of the 6 ways are wrong: one returns nothing, two hand over what this person may not read.
        The check belongs before ranking, in the cache key, and again before the model sees a document.
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Filter inside one shared index | Simple, shared capacity | A small tenant's matches can be hard to reach in an approximate index |
| A partition or index per tenant | Strong separation, easy deletion | Many objects to manage |
| Cache by scope | No sharing across access levels | Fewer cache hits |
| Confirm at the source on every query | Fresh permissions | Latency, and the source must be up |

**Model limits:** ranking here reads every document, so filtering first is free of side effects. A real approximate index examines a limited set of candidates, and a filter applied to that set can leave too few. Real permissions also have inheritance, sharing links and groups inside groups.

## How it's done in production

- [pgvector: filtering](https://github.com/pgvector/pgvector#filtering) covers indexing for filtered queries and, under Multitenancy, warns that tenants sharing an approximate index affect each other's recall. From version 1.0, HNSW iterative index scans are on by default. Checked 2026-12-28.
- [OWASP: vector and embedding weaknesses](https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/) lists cross tenant leaks and asks for permission aware stores and partitioning. Checked 2026-12-28.
- [PostgreSQL: row security policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) puts the filter in the database, and notes that superusers, roles with `BYPASSRLS` and, unless `FORCE ROW LEVEL SECURITY` is set, the table owner skip it. Checked 2026-12-28.

## Interview angle

1. Why is filtering after the search a problem? *Hint:* count what survives a top 3. *Follow-up:* does asking for 30 fix it?
2. Where do the user's permissions come from? *Hint:* list who could forge them. *Follow-up:* what about a tool the model calls?
3. How do you cache answers safely? *Hint:* ask who may share an answer. *Follow-up:* what does it do to the hit rate?
4. Access is revoked. When does the assistant stop using the file? *Hint:* follow every copy of the permission. *Follow-up:* who decides how stale is acceptable?
5. One tenant has a thousand times more documents than another. What changes? *Hint:* think about the candidates an index examines. *Follow-up:* when would you split the index?
6. How do you test that nothing crosses a boundary? *Hint:* seed two tenants with near identical documents. *Follow-up:* which test runs in production?
7. The answer shows no forbidden text but cites a forbidden title. Is that a leak? *Hint:* what does a title say? *Follow-up:* what else reveals that a file exists?
8. An auditor asks what this user's answer was built from. Can you say? *Hint:* check what you recorded for that request. *Follow-up:* what must the record not contain?

## Red flags

- A system prompt as the access control.
- A tenant id read from the request body or a tool argument.
- A cache keyed by the question alone.
- A cached answer that outlives the permission it was built on.
- A nightly permission sync with no statement of how stale it may be.
- Logging retrieved text where more people can read it than the source.

## Challenges

1. **`searchInBatches`**: takes the documents, the user, the query and `{ k, batch, budget }`. Read ranked candidates `batch` at a time, never more than `budget` in total, keeping those the user may read. After each batch, stop if you have `k` of them or the candidates have run out. Return `hits` (at most `k`), `scanned` (how many candidates were read) and `complete`, which is false only when the budget stopped the search.
2. **`createSourceCache`**: returns `set(key, answer, docIds)`, `get(key)` and `forget(docId)`, which removes every answer that used the document and says how many it removed. Setting a key again replaces what it used.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/174-retrieval-that-respects-permissions).

## Go further

Chapter 159 measures whether retrieval finds the right thing, and chapter 167 checks access on every object. The Casebook's guide on [permission aware retrieval](https://frontendcasebook.com/guides/ai/permission-aware-retrieval/) covers the same ground for a design round.
