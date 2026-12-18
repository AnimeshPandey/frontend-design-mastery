# 57 · CRDT and OT Basics

> Level: L5 · Part 15 · Builds on: 15, 28, 33

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/57-crdt-and-ot-basics/).
<!-- casebook:end -->

## The problem

When several people edit the same text at once, each copy receives the others' edits in a different order, and every copy must end up with the same text that keeps everyone's work. The obvious encodings fail. Sending edits as "insert at position 3" and applying them as they arrive, which is operational transformation (OT) without the transform step, leaves the three replicas in the demo disagreeing in all 1,000 delivery orders, because a position means something different once someone else's edit has landed first. Keeping the last writer's whole document makes the replicas agree in 1,000 of 1,000 orders but throws away the other two replicas' edits every time. A sequence CRDT, a conflict-free replicated data type, gives every character a unique id and says which character it was typed after, and it agrees and keeps every edit in 1,000 of 1,000 orders.

## How it works

![Diagram](diagram.svg)

`createRga(replica, initial)` is a small RGA-style sequence. Each inserted character gets an id made of a Lamport counter and the replica number, and records its parent, the character it was typed after. The document is a tree: walking it depth first, with each node's children ordered newest first, gives the text. Because the tree and the ordering rule depend only on the set of operations, not on the order they arrived, every replica that has the same operations shows the same text. A delete marks the character as a tombstone instead of removing it, since other replicas may still send characters typed after it. `insert` and `delete` take a visible index and return the operation to send; `apply` is idempotent.

`concurrentEdits(rng)` has three replicas each make four edits to their own copy of `"!@#$%"` without seeing each other, recording every edit both as a CRDT operation and as an index operation. `runSeed` delivers the other replicas' operations to each replica in a random order that keeps each sender's order (`interleave`), then checks whether the replicas agree and whether each has every surviving character, for the index encoding, the CRDT and last writer wins.

## The code

- [`createRga`, `idOf`, `Op`](crdt-and-ot-basics.ts)
- [`applyIndexOp`, `concurrentEdits`, `interleave`](crdt-and-ot-basics.ts)
- [`runSeed`](crdt-and-ot-basics.ts)

## Run it

```bash
npx tsx chapters/part-15/57-crdt-and-ot-basics/demo.ts
npx vitest run 57-crdt-and-ot-basics
```

<!-- demo-output:start -->
```text
MODEL: 3 replicas of "!@#$%", 4 concurrent edits each, every other replica's edits delivered in 1,000 seeded orders
[1/2] After every edit has arrived everywhere
merge strategy                                             replicas agree  every edit kept
---------------------------------------------------------  --------------  ---------------
index edits applied as they arrive (OT without transform)  0 of 1000       32 of 1000     
last writer wins on the whole document                     1000 of 1000    0 of 1000      
sequence CRDT (ids and parents)                            1000 of 1000    1000 of 1000   
[2/2] Two people type "hello" and "world" at the same spot: both replicas read "worldhello" and "worldhello"
  The CRDT keeps deleted characters as tombstones: on average 3.04 per document here.

RESULT: index edits: replicas agree in 0 of 1000 orders; last writer wins agrees in 1000 but keeps every edit in 0.
        sequence CRDT: agrees and keeps every edit in 1000 of 1000 orders.
```
<!-- demo-output:end -->

## Trade-offs

OT keeps operations as positions and repairs them with transform functions, shifting each incoming edit past the concurrent edits already applied. It needs a central server to order operations in practice, because transforms that are correct for every order across many peers are hard to get right, and it is what Google Docs-style editors use. CRDTs need no central order and work peer to peer and offline (chapter 33), at the price of metadata on every character and tombstones that grow with every delete: 3.04 per document even in this tiny demo. Tombstones can only be collected once every replica has seen the delete, which needs to know who all the replicas are (the first challenge). Both approaches guarantee convergence, not meaning: two people typing at the same place get "worldhello", not a merge either of them chose, and some sequence designs can even interleave characters of concurrent words (the second challenge checks for that). Last writer wins is fine for fields where one value replaces another, such as a title, and wrong for text.

**Model limits:** three replicas, four edits each, all fully concurrent, and every replica receives each sender's operations in order. There is no undo, no rich text, no network, and no transform-based OT to compare against, only OT's operations without the transform. Real CRDTs such as Yjs and Automerge use compact run-length encodings and different ordering rules; the convergence property shown here is the same.

## How it's done in production

- [crdt.tech](https://crdt.tech/): papers, implementations and introductions to CRDTs
- Shapiro, Preguiça, Baquero and Zawirski, [A comprehensive study of convergent and commutative replicated data types](https://hal.inria.fr/inria-00555588/document): the formal basis, including sequence types
- Martin Kleppmann, [CRDTs: the hard parts](https://martin.kleppmann.com/2020/07/06/crdt-hard-parts-hydra.html): interleaving, moves and tombstone costs
- [Yjs docs](https://docs.yjs.dev/) and [Automerge](https://automerge.org/docs/hello/): production CRDT libraries used in browsers
- Ink & Switch, [Local-first software](https://www.inkandswitch.com/local-first/): why CRDTs matter for offline and peer-to-peer apps
- Figma, [How Figma's multiplayer technology works](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/): a server-ordered design that is neither pure OT nor a full CRDT

## Interview angle

1. Why can you not send "insert at position 3" to other editors and apply it directly? *Hint:* Concurrent edits shift positions, so each replica applies the edit somewhere different; the demo's replicas disagree in all 1,000 delivery orders. *Follow-up:* How does OT repair that?
2. What makes a sequence CRDT converge regardless of delivery order? *Hint:* Each character has a unique id and a parent, and the text is a deterministic function of the set of operations, so the same set gives the same text; 1,000 of 1,000 orders agree in the demo. *Follow-up:* Which delivery guarantee does it still need?
3. Why not keep the last writer's version of the document? *Hint:* It converges but drops concurrent work: it keeps every edit in 0 of 1,000 demo orders. *Follow-up:* Where is last writer wins the right choice?
4. Why does a CRDT keep deleted characters? *Hint:* Another replica may still send a character typed after the deleted one, and it needs the parent to place it; tombstones are collected only once every replica has seen the delete. *Follow-up:* What makes that hard in a system where clients come and go?
5. OT or CRDT for a new collaborative editor? *Hint:* OT with a central server is proven and compact; CRDTs allow offline and peer-to-peer at the cost of metadata. Choose by whether you need offline and whether a server orders edits anyway. *Follow-up:* What would you choose for a whiteboard with a server?
6. Two people type at the same place at the same time. What should happen? *Hint:* Each word should stay contiguous, one after the other; some sequence designs interleave characters, which is a known anomaly. *Follow-up:* How would you test for it?
7. How does undo work in a collaborative editor (chapter 15)? *Hint:* Undo must revert only your own operations, expressed as new operations, not a rewind of the shared history. *Follow-up:* What happens if someone edited inside the text you are undoing?
8. How do you keep a CRDT document small? *Hint:* Run-length encode consecutive characters from one replica, collect stable tombstones, and snapshot periodically. *Follow-up:* What does a snapshot lose?

## Red flags

- Broadcasting index-based edits with no transform or ids
- Last writer wins on a whole document that several people edit
- Claiming a CRDT also merges meaning, not just text
- Ignoring tombstone growth on long-lived documents
- Garbage collecting tombstones before every replica has seen the delete
- Undo implemented as rewinding the shared history

## Challenges

1. **`createRgaWithGc`**: the same sequence with a `gc(versionVectors)` method that removes a tombstone once every replica's version vector has seen its delete and no character hangs off it, returning how many it removed.
2. **`interleaves`**: report whether two concurrently typed words failed to stay contiguous in the merged text; the test also checks that this chapter's CRDT never interleaves concurrent typing.

```bash
npx vitest run --config vitest.challenges.config.ts 57-crdt-and-ot-basics
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-15/57-crdt-and-ot-basics).

## Go further

- [Chapter 15](../../part-03/15-undo-redo/) (undo and redo): command history, which collaboration makes per user
- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): delivering operations to every replica
- [Chapter 33](../../part-08/33-offline-sync-conflicts/) (offline sync conflicts): the outbox that sends operations after being offline
- [Chapter 58](../58-rich-text-document-model/) (rich-text document model): a structured document on top of a sequence
