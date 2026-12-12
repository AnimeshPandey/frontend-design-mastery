# 09 · Normalized Cache

> Level: L4 · Part 2 · Builds on: 06

> Lists hold ids and each entity is stored once, so one `updateEntity` updates every list view.

## The problem

API responses are nested trees. The UI clones the same user into a feed, a leaderboard, and a DM list. Updating a display name means three patches (and easy desync). A **normalized** store keeps entities by id and lists as id arrays so writes fan out automatically.

## How it works

![Diagram](../assets/09-normalized-cache.svg)

`EntityStore`:

- `upsert` / `updateEntity`: single source of truth per id
- `setList` / `listIds` / `listEntities`: views are id lists + joins
- `listIntegrity`: every list id resolves or is reported missing

Demo: three lists share `u1`; one patch → three reads see the new name.

## The code

- [`EntityStore`](normalized-cache.ts): upsert, get, listIds, updateEntity, listEntities

## Run it

```bash
npx tsx 09-normalized-cache/demo.ts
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
[3/3] What the numbers mean
  Normalization makes fan-out updates O(1) entity writes.

RESULT: 1 updateEntity → feed/leaderboard/dms all show "Ada Lovelace".
        Shared entities: one write updates N lists.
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

**Model limits:** one in-memory store of entities and id lists; it omits garbage collection of unreferenced entities, nested pagination, partially loaded entities and persistence.

## How it's done in production

- Historical Normalizr / Redux patterns; GraphQL client caches (Apollo, Relay, urql)
- Pagination: page lists of ids, entities elsewhere
- Tombstones for deletes so lists do not resurrect ghosts
- Redux docs [Normalizing state shape](https://redux.js.org/usage/structuring-reducers/normalizing-state-shape): the by-id plus id-list pattern
- Apollo Client [caching overview](https://www.apollographql.com/docs/react/caching/overview): normalization by `__typename` and id
- Relay [thinking in GraphQL](https://relay.dev/docs/principles-and-architecture/thinking-in-graphql/): fragments reading from a normalized store

## Interview angle

1. Why normalize API responses in a client store? *Hint:* Each entity lives once under its id, so one write updates every list that references it and the copies cannot drift. *Follow-up:* Cost of not normalizing.
2. How do you update a user name shown in 12 lists? *Hint:* Call updateEntity once for the user id; each list holds only ids, so all 12 views read the new name on their next join. *Follow-up:* How do subscribers learn which lists to re-render?
3. Design keys for entities without stable ids. *Hint:* Build a compound key from type plus natural fields, or assign a client-generated id and map it to the server id on arrival. *Follow-up:* What happens to lists when a temporary id is replaced?
4. How do you handle deletes / tombstones? *Hint:* Mark the entity deleted instead of removing it so list ids still resolve, then garbage-collect once nothing references it. *Follow-up:* How does listIntegrity report a missing id?
5. With pagination and normalization, where do page lists live? *Hint:* Lists of ids per query or cursor live beside the entity map; pages append ids while entities merge into the shared store. *Follow-up:* How do you merge a page that overlaps the previous one?
6. When is denormalized server-state OK? *Hint:* When data is read-only, shown in one place and replaced wholesale on refetch, so there is no fan-out to keep consistent. *Follow-up:* What signal tells you to migrate to a normalized store?
7. Compare normalized cache to "keep server HTML fragments". *Hint:* Fragments are simplest but cannot update one field across views, while a normalized cache supports targeted and optimistic writes. *Follow-up:* When are server-rendered fragments the better choice?
8. How do GraphQL clients approach this? (prod) *Hint:* Apollo and Relay normalize by __typename plus id into a flat cache and rebuild query results from references. *Follow-up:* What do they do when an object has no id?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/09-normalized-cache).

## Go further

- [Chapter 10](../10-optimistic-ui/) optimistic updates against normalized entities
- [Chapter 12](../12-infinite-scroll/) infinite scroll page lists of ids
