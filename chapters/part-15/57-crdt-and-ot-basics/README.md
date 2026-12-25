# 57 · CRDT and OT Basics

> Level: L5 · Part 15 · Builds on: 15, 28, 33

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/57-crdt-and-ot-basics/).
<!-- casebook:end -->

## The problem

When several people edit the same text at once, each copy receives the others' edits in a different order, and every copy must end up with the same text that keeps everyone's work. The obvious encodings fail. Sending edits as "insert at position 3" and applying them as they arrive, which is operational transformation (OT) without the transform step, leaves the three replicas in the demo disagreeing in all 1,000 delivery orders, because a position means something different once someone else's edit has landed first. Keeping the last writer's whole document makes the replicas agree in 1,000 of 1,000 orders but throws away the other two replicas' edits every time. A sequence CRDT, a conflict-free replicated data type, gives every character a unique id and says which character it was typed after, and it agrees and keeps every edit in 1,000 of 1,000 orders.

## How it works

![Diagram: concurrent edits, then delivery order, then converged text](diagram.svg)

`createRga(replica, initial)` is a small RGA-style sequence. Each inserted character gets an id made of a Lamport counter and the replica number, and records its parent, the character it was typed after. The document is a tree: walking it depth first, with each node's children ordered newest first, gives the text. Because the tree and the ordering rule depend only on the set of operations, not on the order they arrived, every replica that has the same operations shows the same text. A delete marks the character as a tombstone instead of removing it, since other replicas may still send characters typed after it. `insert` and `delete` take a visible index and return the operation to send; `apply` is idempotent.

`concurrentEdits(rng)` has three replicas each make four edits to their own copy of `"!@#$%"` without seeing each other, recording every edit both as a CRDT operation and as an index operation. For each seed, `runSeed` makes a new set of these edits, delivers the other replicas' operations to each replica in a random order that keeps each sender's order (`interleave`), then checks whether the replicas agree and whether each has every surviving character, for the index encoding, the CRDT and last writer wins.

**Live editing.** The third comparison drops the assumption that each sender's operations arrive in order, and lets people edit each other's text. `liveEdits` has three people press 20 keys each, one every 200 ms on average, anywhere in the paragraph, and a fifth of the keys delete a character, so an edit is often typed after a character someone else has just added. `hops` gives every message its own network delay, 20 ms plus a random wait averaging 60 ms (model constants), so a later message can overtake an earlier one, and `deliver` runs each of 500 sessions under four delivery rules. Applied as they arrive, an insert whose parent or a delete whose target has not arrived yet cannot be placed and is skipped: the replicas agreed in 234 of 500 sessions, with 1.99 edits skipped per session. Delivering each sender's edits in order fixed the edits that overtook their own sender's, 405 of 500, but not those typed after someone else's character, and it made unrelated edits wait behind a late one: 88.2 ms to reach the others instead of 80.5. Holding an edit only until its parent or target is here agreed in 500 of 500, never held more than 3 edits, and added 0.3 ms on average to applying on arrival. One server that relays edits in the order it got them, over one ordered connection per client, also agreed in 500 of 500 with nothing held, because an edit typed after another always reaches the server after it; it took 183.8 ms, since every edit makes two hops.

## The code

- [`createRga`, `idOf`, `Op`](crdt-and-ot-basics.ts)
- [`applyIndexOp`, `concurrentEdits`, `interleave`](crdt-and-ot-basics.ts)
- [`runSeed`](crdt-and-ot-basics.ts)
- [`liveEdits`, `hops`, `DELIVERY`, `deliver`](crdt-and-ot-basics.ts)

## Run it

```bash
npx tsx chapters/part-15/57-crdt-and-ot-basics/demo.ts
npx vitest run 57-crdt-and-ot-basics
```

<!-- demo-output:start -->
```text
MODEL: 3 replicas of "!@#$%", 4 concurrent edits each, every other replica's edits delivered in 1,000 seeded orders
[1/3] After every edit has arrived everywhere
merge strategy                                             replicas agree  every edit kept
---------------------------------------------------------  --------------  ---------------
index edits applied as they arrive (OT without transform)  0 of 1000       32 of 1000
last writer wins on the whole document                     1000 of 1000    0 of 1000
sequence CRDT (ids and parents)                            1000 of 1000    1000 of 1000
[2/3] Two people type "hello" and "world" at the same spot: both replicas read "worldhello" and "worldhello"
  The CRDT keeps deleted characters as tombstones: on average 3.04 per document here.
[3/3] Three people edit one paragraph live, 20 keys each, and messages between peers can overtake each other: 500 sessions
how edits are delivered                                        replicas agree  edits skipped (mean)  edits held (worst)  ms to reach others (mean)
-------------------------------------------------------------  --------------  --------------------  ------------------  -------------------------
peer to peer, apply each edit when it arrives                  234 of 500      1.99                  0                   80.5
peer to peer, in each sender's order                           405 of 500      0.59                  6                   88.2
peer to peer, hold an edit until its parent or target is here  500 of 500      0.00                  3                   80.8
one server relays edits in the order it got them               500 of 500      0.00                  0                   183.8

RESULT: index edits: replicas agree in 0 of 1000 orders; last writer wins agrees in 1000 but keeps every edit in 0.
        sequence CRDT: agrees and keeps every edit in 1000 of 1000 orders.
        live editing: on arrival replicas agree in 234 of 500 sessions, in sender order 405; holding each edit for its parent or target 500 at 80.8 ms; a server relay 500 at 183.8 ms.
```
<!-- demo-output:end -->

## Trade-offs

OT keeps operations as positions and repairs them with transform functions, shifting each incoming edit past the concurrent edits already applied. It needs a central server to order operations in practice, because transforms that are correct for every order across many peers are hard to get right, and it is what Google Docs-style editors use. CRDTs need no central order and work peer to peer and offline (chapter 33), at the price of metadata on every character and tombstones that grow with every delete: 3.04 per document even in this tiny demo. Tombstones can only be collected once every replica has seen the delete, which needs to know who all the replicas are (the first challenge). Both approaches guarantee convergence, not meaning: two people typing at the same place get "worldhello", not a merge either of them chose, and some sequence designs can even interleave characters of concurrent words (the second challenge checks for that). Last writer wins is fine for fields where one value replaces another, such as a title, and wrong for text.

A sequence CRDT converges in any order only for operations it can place: each one still needs the character it refers to first, and [Shapiro et al.](https://inria.hal.science/inria-00555588/document) note that causal delivery is enough for every type they study; waiting for the parent or target is a weaker rule that is enough for this one. Sender order, which an ordered connection to each peer gives you, is not enough once people edit each other's text. Either hold each operation until its parent or target is present, a buffer of at most 3 edits that cost almost nothing here, or route every edit through a server, which orders them for you and gives you one place to store them, at the price of an extra hop: 183.8 ms against 80.8 in this model. Applying on arrival and dropping what fails is the rule to avoid: the replicas drift apart without an error.

**Model limits:** the first comparison has three replicas, four edits each, all fully concurrent, and every replica receives each sender's operations in order. There is no undo, no rich text, and no transform-based OT to compare against, only OT's operations without the transform. Real CRDTs such as Yjs and Automerge use compact run-length encodings, and Yjs orders concurrent inserts by a different rule (YATA); the convergence property shown here is the same. Only the live-editing comparison has a network: its typing rate and delays are assumptions, a hop to or from the server costs the same as a peer hop, no message is lost or duplicated, a skipped edit is never asked for again, and the server only relays edits; it does not store, check or transform them.

## How it's done in production

- [crdt.tech](https://crdt.tech/): papers, implementations and introductions to CRDTs
- Shapiro, Preguiça, Baquero and Zawirski, [A comprehensive study of convergent and commutative replicated data types](https://inria.hal.science/inria-00555588/document): the formal basis, including sequence types
- Martin Kleppmann, [CRDTs: the hard parts](https://martin.kleppmann.com/2020/07/06/crdt-hard-parts-hydra.html): interleaving, moves and tombstone costs
- [Yjs docs](https://docs.yjs.dev/) and [Automerge](https://automerge.org/docs/hello/): production CRDT libraries used in browsers
- Ink & Switch, [Local-first software](https://www.inkandswitch.com/essay/local-first/): why CRDTs matter for offline and peer-to-peer apps
- Figma, [How Figma's multiplayer technology works](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/): a server-ordered design inspired by CRDTs that uses no OT

## Interview angle

1. Why can you not send "insert at position 3" to other editors and apply it directly? *Hint:* Concurrent edits shift positions, so each replica applies the edit somewhere different; the demo's replicas disagree in all 1,000 delivery orders. *Follow-up:* How does OT repair that?
2. What makes a sequence CRDT converge regardless of delivery order? *Hint:* Each character has a unique id and a parent, and the text is a deterministic function of the set of operations, so the same set gives the same text; 1,000 of 1,000 orders agree in the demo. *Follow-up:* Which delivery guarantee does it still need?
3. Why not keep the last writer's version of the document? *Hint:* It converges but drops concurrent work: it keeps every edit in 0 of 1,000 demo orders. *Follow-up:* Where is last writer wins the right choice?
4. Why does a CRDT keep deleted characters? *Hint:* Another replica may still send a character typed after the deleted one, and it needs the parent to place it; tombstones are collected only once every replica has seen the delete. *Follow-up:* What makes that hard in a system where clients come and go?
5. OT or CRDT for a new collaborative editor? *Hint:* OT with a central server is proven and compact; CRDTs allow offline and peer-to-peer at the cost of metadata. Choose by whether you need offline and whether a server orders edits anyway. *Follow-up:* What would you choose for a whiteboard with a server?
6. Two people type at the same place at the same time. What should happen? *Hint:* Each word should stay contiguous, one after the other; some sequence designs interleave characters, which is a known anomaly. *Follow-up:* How would you test for it?
7. Is delivering each sender's edits in order enough for a CRDT? *Hint:* Not once people edit each other's text: an edit typed after someone else's character can arrive before that character does, and in sender order live replicas agreed in only 405 of 500 sessions (234 when applied on arrival). *Follow-up:* Why did sender order also slow edits down, 88.2 ms against 80.5?
8. Would you send live CRDT edits peer to peer or through a server? *Hint:* Holding each edit until its parent or target is here agreed in 500 of 500 sessions at 80.8 ms with at most 3 waiting; a server relay also agreed in 500 but took 183.8 ms, because every edit makes two hops. *Follow-up:* What does the server give you besides order?

## Red flags

- Broadcasting index-based edits with no transform or ids
- Last writer wins on a whole document that several people edit
- Claiming a CRDT also merges meaning, not just text
- Ignoring tombstone growth on long-lived documents
- Garbage collecting tombstones before every replica has seen the delete
- Undo implemented as rewinding the shared history
- Applying remote edits as they arrive and dropping the ones that cannot be placed yet

## Challenges

1. **`createRgaWithGc`**: the same sequence with a `gc(versionVectors)` method that removes a tombstone once every replica's version vector has seen its delete and no character hangs off it, returning how many it removed.
2. **`interleaves`**: report whether two concurrently typed words failed to stay contiguous in the merged text; the test also checks that this chapter's CRDT never interleaves two words typed left to right at the same spot.

```bash
npx vitest run --config vitest.challenges.config.ts 57-crdt-and-ot-basics
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-15/57-crdt-and-ot-basics).

## Go further

- [Chapter 15](../../part-03/15-undo-redo/) (undo and redo): command history, which collaboration makes per user
- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): delivering operations to every replica
- [Chapter 33](../../part-08/33-offline-sync-conflicts/) (offline sync conflicts): the outbox that sends operations after being offline
- [Chapter 58](../58-rich-text-document-model/) (rich-text document model): a structured document on top of a sequence
