# 09 · Normalized Cache

> Lists hold ids; entities live once — one `updateEntity` updates every list view.

## The problem

API responses are nested trees. The UI clones the same user into a feed, a leaderboard, and a DM list. Updating a display name means three patches (and easy desync). A **normalized** store keeps entities by id and lists as id arrays so writes fan out automatically.

## How it works

![Diagram](../assets/09-normalized-cache.svg)

`EntityStore`:

- `upsert` / `updateEntity` — single source of truth per id
- `setList` / `listIds` / `listEntities` — views are id lists + joins
- `listIntegrity` — every list id resolves or is reported missing

Demo: three lists share `u1`; one patch → three reads see the new name.

## The code

- [`EntityStore`](normalized-cache.ts) — upsert, get, listIds, updateEntity, listEntities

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

## How it's done in production

- Historical Normalizr / Redux patterns; GraphQL client caches (Apollo, Relay, urql)
- Pagination: page lists of ids, entities elsewhere
- Tombstones for deletes so lists do not resurrect ghosts

## Interview angle

1. Why normalize API responses in a client store? *Follow-up:* Cost of not normalizing.
2. How do you update a user name shown in 12 lists?
3. Design keys for entities without stable ids.
4. How do you handle deletes / tombstones?
5. Pagination + normalization — where do page lists live?
6. When is denormalized server-state OK?
7. Compare normalized cache to “keep server HTML fragments”.
8. How do GraphQL clients approach this? (prod)

## Red flags

- Deep-cloning server trees into every parent view
- Mutating nested objects shared across lists without a store
- No story for deletes or GC of orphaned entities

## Challenges

1. **`CompoundEntityStore`** — type+id compound keys.
2. **`EntityStoreWithGc`** — GC entities not referenced by any list.

```bash
npx vitest run --config vitest.challenges.config.ts 09-normalized-cache
```

## Go further

- Chapter 10 optimistic updates against normalized entities
- Chapter 12 infinite scroll page lists of ids
