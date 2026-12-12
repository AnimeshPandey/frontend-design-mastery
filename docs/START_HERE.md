# Start here: your first hour

Guess first. A number you predicted and got wrong is one you'll remember in an interview.

```bash
npm install
```

## Stop 1: debounce tax (15 min)

A search box receives **200** key events in 2 seconds (one every 10 ms).

**Guess:** How many network calls if you fetch on every key? With debounce 300 ms? With throttle 100 ms?

```bash
npm run demo -- 01
```

Then read [01-debounce-throttle](../chapters/part-01/01-debounce-throttle/).

## Stop 2: the waterfall (20 min)

Three APIs each take **200 ms**. None depends on another.

**Guess:** Total wait with `await` in a loop vs `Promise.all`? If `c` depends on `a` and `b`?

```bash
npm run demo -- 07
```

Then read [07-request-waterfalls](../chapters/part-02/07-request-waterfalls/).

## Stop 3: 50,000 rows (20 min)

A list has **50,000** rows, 36 px tall, in a 600 px viewport (overscan 3).

**Guess:** DOM nodes if you mount every row? With virtualization at mid-scroll?

```bash
npm run demo -- 11
```

Then read [11-virtualized-list](../chapters/part-03/11-virtualized-list/).

## Stop 4: whole design (20 min)

A user types fast; responses return out of order.

**Guess:** What UI bug appears without abort/latest-wins? Roughly how many wrong paints in the scripted design demo?

```bash
npx tsx designs/01-typeahead/demo.ts
```

Then read [designs/01-typeahead](../designs/01-typeahead/) and skim [interviews/01-typeahead.md](../interviews/01-typeahead.md).

## Next

v3.0 ships **143 chapters**, **4 designs**, **38 mocks**, **572 quiz Qs**, **1144 flashcards**. Pick a track in [STUDY_PLAN.md](STUDY_PLAN.md), skim [CHEATSHEET.md](CHEATSHEET.md), or `npm run quiz -- --answers`. Open an issue if a demo number looks wrong.
