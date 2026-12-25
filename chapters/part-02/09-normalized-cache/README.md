# 09 · Normalized Cache

> Level: L4 · Part 2 · Builds on: 06

> Lists hold ids and each entity is stored once, so one `updateEntity` updates every list view.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/09-normalized-cache/). Bug cases on this topic: [Normalized State for Lists](https://frontendcasebook.com/redux-normalized-entities/).
<!-- casebook:end -->

## The problem

API responses are often nested trees. The UI clones the same user into a feed, a leaderboard, and a DM list. Updating a display name means three patches (and easy desync). A **normalized** store keeps entities by id and lists as id arrays so writes fan out automatically.

## How it works

![Diagram: lists, then entities, then 1 write](diagram.svg)

`EntityStore`:

- `upsert` / `updateEntity`: single source of truth per id
- `setList` / `listIds` / `listEntities`: views are id lists + joins
- `listIntegrity`: every list id resolves or is reported missing

Demo: three lists share `u1`; one patch → three reads see the new name.

The third comparison scales that up. `feedLists` builds 20 lists of 50 rows from 200 users, with popular users appearing in many lists, and `renameCost` applies 100 renames. Keeping a copy of each user in each list and patching only the list the edit came from left 462 copies showing the old name. Refetching every list after each edit was always correct but cost 2000 requests and re-rendered 100000 rows. A normalized store needed one write per rename, yet lists subscribed to the whole store still re-rendered all 100000 rows. When each row subscribed to its own entity, the same renames re-rendered 1061 rows, only the ones that showed a renamed user.

## The code

- [`EntityStore`](normalized-cache.ts): upsert, get, listIds, updateEntity, listEntities

## Run it

```bash
npx tsx chapters/part-02/09-normalized-cache/demo.ts
npx vitest run 09-normalized-cache
```

<!-- demo-output:start -->
```text
SIMULATION: 3 lists sharing user entities; one patch to u1
[1/3] One write, three list reads
list         u1 name after 1 updateEntity
-----------  ----------------------------
feed         Ada Lovelace
leaderboard  Ada Lovelace
dms          Ada Lovelace
[2/3] What changed
  Lists store ids only; updateEntity patched the single entity record.
  A denormalized tree would have needed one patch per list copy.
[3/3] 100 renames across 20 lists of 50 rows drawn from 200 users
how lists hold users                                  copies left showing the old name  requests  rows re-rendered
----------------------------------------------------  --------------------------------  --------  ----------------
a copy in each list, patch the list that was edited   462                               0         139
a copy in each list, refetch every list               0                                 2000      100000
normalized, every list subscribes to the whole store  0                                 0         100000
normalized, each row subscribes to its entity         0                                 0         1061

RESULT: 1 updateEntity → feed/leaderboard/dms all show "Ada Lovelace".
        Shared entities: one write updates N lists.
        100 renames: patching only the edited list left 462 copies showing the old name; refetching every list cost 2000 requests; a normalized store re-rendered 100000 rows when lists subscribed to the whole store and 1061 when rows subscribed to their entity.
```
<!-- demo-output:end -->

**Experiment:** `updateEntity` a user not on `dms`. Do other lists still update correctly?

## Trade-offs

| | Normalized | Denormalized trees |
|---|---|---|
| Updates | O(1) entity write | Patch every copy |
| Reads | Join ids → entities | Ready-to-render |
| Complexity | Schema + GC | Simple until fan-out hurts |

Normalization pays off once the same entity appears in more than one place. For a single list that is never edited, the join cost and key bookkeeping buy you nothing, and cascading deletes and orphan cleanup become the hidden bill.

Normalizing fixes consistency; how components subscribe decides the render cost. A list that re-renders on every store change gives back most of what normalization saved, so subscribe rows, or selectors, to the entity they show.

**Model limits:** one in-memory store of entities and id lists; it omits garbage collection of unreferenced entities, nested pagination, partially loaded entities and persistence. The rename comparison counts rows re-rendered without memoization, ignores how long refetches take and draws list membership from one skewed random distribution.

## How it's done in production

- Normalizr (no longer maintained) and Redux Toolkit's `createEntityAdapter`; GraphQL client caches (Apollo, Relay, urql's opt-in Graphcache)
- Pagination: page lists of ids, entities elsewhere
- Tombstones for deletes so lists do not resurrect ghosts
- Redux docs [Normalizing state shape](https://redux.js.org/usage/structuring-reducers/normalizing-state-shape): the by-id plus id-list pattern
- Apollo Client [caching overview](https://www.apollographql.com/docs/react/caching/overview): normalization by `__typename` and id
- Relay [thinking in GraphQL](https://relay.dev/docs/principles-and-architecture/thinking-in-graphql/): a normalized map from IDs to records, with each view subscribed to the IDs it reads

## Interview angle

1. Why normalize API responses in a client store? *Hint:* Each entity lives once under its id, so one `updateEntity` changed the name in the feed, the leaderboard and the DMs at once. *Follow-up:* What does skipping normalization cost?
2. What goes wrong when each list keeps its own copy of a user? *Hint:* Patching only the edited list left 462 copies showing the old name across 100 renames. *Follow-up:* How would a user notice?
3. Why not refetch every list after an edit? *Hint:* Always correct, but 2000 requests and 100000 re-rendered rows for 100 renames. *Follow-up:* When is refetching still the right call?
4. Does normalization make updates cheap to render by itself? *Hint:* Lists subscribed to the whole store still re-rendered 100000 rows; rows subscribed to their entity re-rendered 1061. *Follow-up:* How do selectors or per-entity hooks get there?
5. How do you key entities without stable ids? *Hint:* Build a compound key from the type and natural fields, or assign a client id and map it to the server id when it arrives (challenge 1). *Follow-up:* What happens to lists when a temporary id is replaced?
6. How do you handle deletes? *Hint:* Mark the entity deleted so list ids still resolve, then collect it once nothing references it (challenge 2). *Follow-up:* How does `listIntegrity` report a missing id?
7. With pagination, where do page lists live? *Hint:* Lists of ids per query or cursor sit beside the entity map; pages append ids while entities merge into the shared store. *Follow-up:* How do you merge a page that overlaps the previous one?
8. How do GraphQL clients approach this? *Hint:* Both normalize into a flat cache and rebuild query results from references; Apollo keys by type name plus id, Relay by a globally unique id. *Follow-up:* What do they do with an object that has no id?

## Red flags

- Deep-cloning server trees into every parent view
- Mutating nested objects shared across lists without a store
- No story for deletes or GC of orphaned entities
- Storing derived values in the entity map instead of computing them from entities

## Challenges

1. **`CompoundEntityStore`**: type+id compound keys.
2. **`EntityStoreWithGc`**: GC entities not referenced by any list.

```bash
npx vitest run --config vitest.challenges.config.ts 09-normalized-cache
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-02/09-normalized-cache).

## Go further

- [Chapter 10](../10-optimistic-ui/) optimistic updates against normalized entities
- [Chapter 12](../../part-03/12-infinite-scroll/) infinite scroll page lists of ids
