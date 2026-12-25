# 46 · Query Cache and Invalidation

> Level: L5 · Part 13 · Builds on: 06, 08, 09, 10

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/46-query-cache-and-invalidation/). Bug cases on this topic: [GraphQL Overfetch in the Browser](https://frontendcasebook.com/graphql-overfetch/), [Cursor Pagination vs Offset](https://frontendcasebook.com/pagination-cursor/).
<!-- casebook:end -->

## The problem

A query cache keeps server data so twelve screens can read it without twelve requests. The trouble starts with the first write. After a mutation, every cached query that included the changed data is now wrong, and the cache cannot know which ones unless something tells it. In the demo, 20 seeded mutations against a todo API with 12 mounted screens and no invalidation leave 8 of the 12 screens showing stale data, and 123 stale reads along the way. Invalidating everything after every write fixes staleness with 240 refetches, a refetch storm. Tag invalidation refetches only what each mutation touched: 0 stale reads with 58 refetches. Separately, eight components that mount the same query at the same moment should cost 1 request, not 8.

## How it works

![Diagram: mutation, then tag invalidation, then refetch](diagram.svg)

`seedDb()` creates nine todos in three projects and `applyMutation(db, m)` applies a `rename`, `toggle`, `add`, `move` or `remove` on the server. `SCREENS` are the mounted queries: a list per project, six detail views, per-project open counts (`stats`), a title search and a total `count`. Each `Query` has a `key`, a `run(db)` that computes its server result and a `tags(data)` function that says what the result contains. A project list provides its list tag plus one `todo:<id>` tag per item it returned, so a list depends on the items that are in it right now.

`invalidates(m, before)` returns the tags a mutation touches: a rename touches the todo and `titles`, a move touches the todo, the destination list and `stats`, and so on. The old list of a moved todo is not named: it is reached through the `todo:<id>` tag it provided. `runCache(mutations, strategy)` fetches every screen once, then after each mutation refetches nothing (`none`), every screen whose cached tags intersect the mutation's tags (`tags`), or every screen (`everything`), and uses `staleScreens` to compare each cached result with a fresh server result. `createQueryClient(fetcher)` keeps a map of in-flight promises by key, so concurrent callers of the same key share one request, and the entry is removed when it settles so a failure is not cached.

## The code

- [`seedDb`, `applyMutation`, `script`](query-cache-and-invalidation.ts)
- [`SCREENS`, `invalidates`](query-cache-and-invalidation.ts)
- [`runCache`, `staleScreens`](query-cache-and-invalidation.ts)
- [`createQueryClient`](query-cache-and-invalidation.ts)

## Run it

```bash
npx tsx chapters/part-13/46-query-cache-and-invalidation/demo.ts
npx vitest run 46-query-cache-and-invalidation
```

<!-- demo-output:start -->
```text
MODEL: 12 mounted screens over one todo API, 20 seeded mutations
[1/3] Invalidation strategies
strategy               refetches  stale reads  stale screens at end
---------------------  ---------  -----------  --------------------
no invalidation        0          123          8 of 12
tag invalidation       58         0            0 of 12
invalidate everything  240        0            0 of 12
  Still wrong without invalidation: list:p1, list:p2, list:p3, todo:t1, todo:t5, stats, search:all, count.
[2/3] Eight components mount the same query at once
client           requests
---------------  --------
no dedup         8
in-flight dedup  1
[3/3] What the numbers mean
  Tags refetch what a mutation touched; everything else is either stale or a refetch storm.

RESULT: no invalidation: stale on 8 of 12 screens; tags: 0 stale with 58 refetches; everything: 240 refetches.
        8 simultaneous mounts of one query: 1 request with in-flight dedup.
```
<!-- demo-output:end -->

## Trade-offs

Tag invalidation is precise only if the tags are: every query must provide tags for everything it contains, and every mutation must name what it changes, so a forgotten tag is a stale screen that no test of the happy path catches. Invalidating everything, or a broad key prefix, cannot miss anything but multiplies server load with the number of mounted queries. Writing the mutation's response straight into the cache (a manual update) saves the refetch but duplicates server logic on the client, and it is hard to get right for derived results like counts and sorted lists. Optimistic updates (chapter 10) show the change before the server confirms it and need a rollback path. Normalized caches (chapter 09) update an entity once everywhere it appears, at the cost of a schema and of lists that still need a refetch or a manual update when membership changes.

**Model limits:** refetches are synchronous and free, there is no stale time, no garbage collection of unmounted queries and no network failure, and every screen is mounted for the whole run. Real libraries refetch only active queries: TanStack Query marks the rest stale for their next mount, and RTK Query drops them. The comparison still holds: staleness comes from missing invalidation and load comes from broad invalidation, and tags trade a little bookkeeping for both.

## How it's done in production

- TanStack Query, [Query invalidation](https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation) and [Important defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults): invalidating by key prefix, stale time and refetch triggers
- Redux Toolkit, [RTK Query automated re-fetching](https://redux.js.org/toolkit/rtk-query/usage/automated-refetching): `providesTags` and `invalidatesTags`, including per-item and LIST tags
- TanStack Query, [Render optimizations](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations): structural sharing and reference stability
- TanStack Query, [Infinite queries](https://tanstack.com/query/latest/docs/framework/react/guides/infinite-queries): how loaded pages are refetched in sequence
- SWR, [Understanding SWR](https://swr.vercel.app/docs/advanced/understanding) and [Performance](https://swr.vercel.app/docs/advanced/performance#deduplication): stale-while-revalidate states and deduplication
- Apollo Client, [Caching overview](https://www.apollographql.com/docs/react/caching/overview): a normalized cache that updates entities in place

## Interview angle

1. A mutation succeeded but three screens still show old data. How do you design invalidation? *Hint:* Have each query declare tags for what it contains and each mutation declare what it touches, then refetch queries whose tags intersect; in the demo that is 0 stale reads with 58 refetches. *Follow-up:* How do you catch a forgotten tag before users do?
2. Why not just invalidate everything after every write? *Hint:* It is correct but costs one refetch per mounted query per mutation, 240 in the demo instead of 58, and the storm grows with every screen added. *Follow-up:* What does that do to the server during a bulk edit?
3. How does moving an item between lists invalidate the old list? *Hint:* The old list provided a tag for each item it returned, so invalidating the item's tag reaches it without the mutation knowing where the item used to be. *Follow-up:* What happens if the list only provided a list tag?
4. Why deduplicate in-flight requests, and what must you not cache? *Hint:* Eight components mounting together should share one promise; remove the entry when it settles so a failed request is retried rather than shared forever. *Follow-up:* How does dedup interact with abort when one of the eight unmounts (chapter 08)?
5. When would you update the cache from the mutation response instead of refetching? *Hint:* When the response contains the full updated entity and no derived data depends on it; counts, sorts and filters still need a refetch. *Follow-up:* How do you keep that from drifting from server logic?
6. What is structural sharing and why does it matter for rendering? *Hint:* After a refetch, reuse old references for subtrees that are deeply equal, so memoized components and selectors see no change where nothing changed. *Follow-up:* What does it cost on a 5 MB response?
7. How should an infinite list refetch after invalidation? *Hint:* Refetch the loaded pages in order from the first, using the cursor each fresh page returns, because stored cursors go stale when rows are inserted or removed, duplicating or skipping rows. *Follow-up:* When would you refetch only the first page and drop the rest?
8. How does a query cache differ from a normalized cache? *Hint:* A query cache stores results by request key and invalidates them; a normalized cache stores entities by id and patches every view of them, but list membership changes still need a refetch or a manual update (chapter 09). *Follow-up:* Which would you pick for a dashboard of independent widgets?

## Red flags

- Mutations with no invalidation, relying on the user to refresh
- Invalidating the whole cache after every write
- Lists that provide only a list tag, so item changes never reach them
- Caching a rejected promise, so one failure sticks until reload
- Copying query results into a separate store and invalidating only the cache
- Refetching an infinite list with stored cursors after rows were inserted

## Challenges

1. **`replaceEqualDeep`**: return the new value but reuse references from the previous value for every subtree that is deeply equal, and return the previous value itself when nothing changed.
2. **`createInfiniteQuery`**: a paginated query with `fetchNext()`, `items()` and `invalidate()`; invalidation refetches as many pages as were loaded, starting from the first and following the fresh `next` cursors.

```bash
npx vitest run --config vitest.challenges.config.ts 46-query-cache-and-invalidation
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-13/46-query-cache-and-invalidation).

## Go further

- [Chapter 06](../../part-02/06-http-cache-headers/) (HTTP cache headers): the browser cache underneath the query cache
- [Chapter 08](../../part-02/08-abort-races-and-stale/) (abort, races and stale responses): cancelling a deduplicated request safely
- [Chapter 09](../../part-02/09-normalized-cache/) (normalized cache): entities by id as an alternative to results by key
- [Chapter 10](../../part-02/10-optimistic-ui/) (optimistic UI): showing a mutation before the refetch confirms it
- Dominik Dorfmeister, [Automatic query invalidation after mutations](https://tkdodo.eu/blog/automatic-query-invalidation-after-mutations): wiring invalidation into the mutation layer
