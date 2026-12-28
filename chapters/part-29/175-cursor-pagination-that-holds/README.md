# 175 · Cursor Pagination That Holds

> Level: L5 · Part 29 · Builds on: 10

## The problem

A list is read in pages while other people add and remove rows. With page numbers, or `offset`, each request counts from the top again. One new row pushes everything down, so the next page repeats a row. One deleted row pulls everything up, so a row is never shown.

Switching to a cursor is not enough on its own. If the cursor is only the time of the last row, and another row has the same time, asking for older rows leaves it out for good.

## How it works

![Diagram: sort by time, then a unique id, then send the last row as an opaque cursor, then ask for rows after that position](diagram.svg)

Sort by the column the reader cares about and finish with a unique one, here `created` and then `id`. The cursor is the pair from the last row of the page. The next request asks for rows that come strictly after that pair in the same order. In SQL a row comparison does this: `WHERE (created, id) < ($1, $2)`, with an index on the two columns.

Keep the cursor opaque, so clients do not build their own and you can change what is inside. Put the filter in it and reject a cursor that arrives with a different one. A cursor only says where to continue. It grants nothing, so the query still applies permissions.

## The code

[`cursor-pagination-that-holds.ts`](cursor-pagination-that-holds.ts) has the three kinds of page, the cursor and a reader that changes the data after the first page. The rows live in an array, so sorting and filtering stand in for the database.

## Run it

```bash
npx tsx chapters/part-29/175-cursor-pagination-that-holds/demo.ts
npx vitest run chapters/part-29/175-cursor-pagination-that-holds
```

<!-- demo-output:start -->
```text
six rows, newest first, read page by page; the data changes after page one
way, and what happens               seen twice  missed  outcome
----------------------------------  ----------  ------  -------
offset, a row is added              e           none    REPEATS
offset, a row is deleted            none        d       SKIPS  
time cursor, two rows share a time  none        c       SKIPS  
time and id cursor, add and delete  none        none    holds  

RESULT: 3 of the 4 ways lose or repeat a row that never changed.
        A cursor must name a position in a complete order, so end the sort with a unique column.
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Offset | Jump to any page, simple | Repeats and skips, and deep pages are slow |
| Cursor on time and id | Steady under inserts and deletes, uses an index | No jumping to page 50 |
| Snapshot of ids at the first request | A frozen list | Storage, expiry and stale content |
| Total count beside the page | Shows how much there is | A second query that can be costly |

**Model limits:** a row whose sort value changes while someone is paging can still be seen twice or not at all. Sorting by `updated` has this problem. Prefer a value that never changes, or say that the list is a moving view and remove repeats in the client by id.

## How it's done in production

- [PostgreSQL: LIMIT and OFFSET](https://www.postgresql.org/docs/current/queries-limit.html) says to order by something that gives a unique order, and that rows skipped by `OFFSET` still have to be computed. Checked 2026-12-28.
- [PostgreSQL: row constructor comparison](https://www.postgresql.org/docs/current/functions-comparisons.html#ROW-WISE-COMPARISON) defines how `(a, b) < (c, d)` compares pairs field by field. Checked 2026-12-28.
- [Relay: cursor connections](https://relay.dev/graphql/connections.htm) specifies cursors that clients treat as opaque, with `hasNextPage` beside them. Checked 2026-12-28.

## Interview angle

1. Why does page 2 repeat a row? *Hint:* count what moved after the first request. *Follow-up:* when would it skip one instead?
2. You switched to a timestamp cursor and rows are missing. Why? *Hint:* think about two rows created together. *Follow-up:* how do you fix it without a new column?
3. Write the query for the next page. *Hint:* compare the pair, not each column alone. *Follow-up:* which index serves it?
4. What goes in the cursor, and why is it opaque? *Hint:* list what the server needs to continue. *Follow-up:* what happens when you change the sort?
5. A user edits the cursor. What is the worst case? *Hint:* keep position and permission apart here. *Follow-up:* when would you sign it?
6. The product wants page numbers. What do you say? *Hint:* ask what people do with page 50. *Follow-up:* where is offset still fine?
7. The list is sorted by last activity. What breaks? *Hint:* move a row while someone is reading. *Follow-up:* what does the client do about repeats?
8. The reader wants to go back one page. How? *Hint:* reverse the comparison and the order. *Follow-up:* what do you return first?

## Red flags

- A cursor on a column that is not unique.
- Sorting with no final tiebreak and hoping the database keeps the order.
- A page number sent as a cursor.
- Trusting the cursor to decide what the user may see.
- An empty last page on every list because there is no way to say there is no more.

## Challenges

1. **`previousPage`**: takes the rows, a row and a page size. Return the rows just before that row in `newestFirst` order, where the id breaks ties: at most `size` of them, the closest ones, in that same order.
2. **`pageWithNext`**: takes the rows, a row or `null`, and a size. Return `{ rows, next }`, where `next` is the last row of the page if more rows follow it and `null` if not.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/175-cursor-pagination-that-holds).

## Go further

Chapter 10 handles the client side of a list that changes under the reader. The Casebook's guide on [API design](https://frontendcasebook.com/guides/backend/api-design/) places pagination among the other choices for a list endpoint.
