# 96 · Authorization in the UI

> Level: L5 · Part 21 · Builds on: 46, 73, 48

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/96-authorization-in-the-ui/).
<!-- casebook:end -->

## The problem

A document workspace lets people share folders and files with other people and with groups, like many enterprise products. Its single-page app decides which buttons to show the way many apps start out: the sign-in token says the user is an `admin`, `member` or `guest`, and the bundle maps roles to actions. On a folder of 50 documents, that guessed 80.2 of the 200 View, Edit, Share and Delete buttons wrong, because sharing here is per folder and per document, not per role. Members saw Edit on documents nobody had shared with them, clicked it, and got an error. The obvious fix, asking the server about every button, was correct but took 2789 ms and 200 requests per screen.

Then come the quieter failures. A manager removes a contractor from a project, then uploads a sensitive plan to the same document a few seconds later. The contractor's tab can still show the document as editable for minutes, and in 37 of 400 such cases the server, reading a replica that had not yet seen the removal, sent them the new content. This is what the Zanzibar paper calls the "new enemy" problem. The UI cannot enforce access, but it decides what people believe they can do, how often it asks, and what it caches.

## How it works

![Diagram: UI asks, then batched check, then relationship graph](diagram.svg)

**Relationships, not roles.** `workspace` builds a workspace whose access is a set of relationship tuples, as in Google's Zanzibar and its open-source descendants such as SpiceDB and OpenFGA: `doc:d1#parent@folder:f3`, `folder:f3#editor@group:eng#member`, `group:eng#member@user:u7`. `check` answers "can this user view, edit or own this object?" by following three kinds of edge: direct tuples and group usersets (`group:eng#member`), implied relations (an owner is an editor, an editor is a viewer), and parent folders, so sharing a folder shares everything inside it. Role-based access control (RBAC) cannot say "this document is shared with Ana" without inventing a role per document. Attribute-based rules (ABAC) handle conditions such as time or labels, but a sharing graph is relationships. Real systems combine them.

**Ask once per screen.** `screen` compares four ways to decide 200 buttons. Shipping roles in the bundle costs nothing and is wrong. One check per button is right, but six requests at a time over an 80 ms round trip makes 2789 ms. One batched check is one request (86 ms), and because it shares results across the batch, the server reads 322 tuples instead of 3433. Returning permissions with the list response, as GitHub's API does with a `permissions` object on each repository and Google Drive's with `capabilities` on each file, removes even that request (6 ms of server work), but the answer is now as old as the response.

**Revocation is the hard part.** `revoke` replays 400 revocations of someone with a document open, under five policies:

- **A five-minute client decision cache** left the controls up for 73.2 s on average and 276.3 s at the 95th percentile. A 30-second cache cut that to 9.3 s.
- **Pushing revocations** to the open tab (the realtime channel from chapter 28) flipped the UI to read-only in 0.3 s.
- **Typing lost:** editors lost 2.6 s of typing with the five-minute cache, because autosave got a 403 and flipped the UI, and 0.3 s with push. Readers have no autosave to tell them.

The client cache changes only what people see. The data is decided on the server. When the owner adds content and the revoked user's tab refetches, a check on any replica leaked the new content in 37 of 400 cases. A Zanzibar-style consistency token, a zookie or a ZedToken, makes the check at least as fresh as the content: it leaked 0, and its average latency over a typical day stayed at 5.1 ms, because most content is old enough for any replica. Reading the leader every time also leaks 0, but costs 45 ms per check.

**Depth costs reads.** `chain` builds a document shared only at the top of a folder chain, through two nested groups. One check read 13 tuples at depth 1 and 55 at depth 8. A batch of 200 that shares results read 349 tuples at depth 8, instead of 6350 for separate checks. Batch APIs save round trips and can share this work: SpiceDB's bulk check groups checks with the same permission and subject, and OpenFGA offers batch check and list-objects.

## The code

- [`Store`, `check`](authorization-in-the-ui.ts): relationship tuples and a check that follows usersets, implied relations and parents, with a cycle guard
- [`workspace`, `bundled`, `STRATEGIES`, `screen`](authorization-in-the-ui.ts): a seeded workspace and four ways to decide a screen's buttons
- [`POLICIES`, `revocations`, `revoke`, `readMix`, `checkLatency`](authorization-in-the-ui.ts): revocations with a document open, client caches, pushes and server consistency
- [`chain`](authorization-in-the-ui.ts): folder depth against tuple reads

## Run it

```bash
npx tsx chapters/part-21/96-authorization-in-the-ui/demo.ts
npx vitest run 96-authorization-in-the-ui
```

<!-- demo-output:start -->
```text
MODEL: a document workspace (120 people, 12 groups, 300 nested folders, 2,000 documents) whose sharing is relationship tuples, as in Zanzibar
[1/3] One folder screen: 50 documents with View, Edit, Share and Delete buttons, for each of 120 people
strategy                            requests  time to decide  tuple reads on the server  buttons shown but denied  buttons hidden but allowed
----------------------------------  --------  --------------  -------------------------  ------------------------  --------------------------
roles shipped in the bundle         0         0 ms            0                          79.4                      0.8
one check per button                200       2789 ms         3433                       0.0                       0.0
one batched check                   1         86 ms           322                        0.0                       0.0
permissions returned with the list  0         6 ms            322                        0.0                       0.0
[2/3] 400 revocations: someone loses access while the document is open, then the owner adds new content
policy                                                  controls still shown, average  95th percentile  typing lost by editors  new content leaked  check latency, typical day
------------------------------------------------------  -----------------------------  ---------------  ----------------------  ------------------  --------------------------
cache decisions 5 min, server reads a replica           73.2 s                         276.3 s          2.6 s                   37 of 400           5.0 ms
cache decisions 30 s, server reads a replica            9.3 s                          29.0 s           2.5 s                   37 of 400           5.0 ms
push revocations, server reads a replica                0.3 s                          0.3 s            0.3 s                   37 of 400           5.0 ms
push revocations, server checks at the content's token  0.3 s                          0.3 s            0.3 s                   0 of 400            5.1 ms
push revocations, server always reads the leader        0.3 s                          0.3 s            0.3 s                   0 of 400            45.0 ms
[3/3] What one check costs as folders nest: View on a document shared only at the top folder, through two nested groups
folder depth  reads for one check  reads for 200 separate checks  reads for one batch of 200
------------  -------------------  -----------------------------  --------------------------
1             13                   1450                           307
2             19                   2150                           313
4             31                   3550                           325
8             55                   6350                           349

RESULT: bundled roles guess 80.2 of 200 buttons wrong per screen; one check per button is right but takes 2789 ms over 200 requests, one batch 86 ms
        after a revocation a 5-minute decision cache leaves controls up for 73.2 s on average, a pushed revocation 0.3 s
        checks on any replica leak new content in 37 of 400 revocations; a consistency token leaks none and averages 5.1 ms against 45 ms on the leader
        at depth 8 one check reads 55 tuples; a batch that shares results reads 349 for 200 checks instead of 6350
```
<!-- demo-output:end -->
## Trade-offs

Batching and embedding permissions trade freshness for speed, and a decision cache trades freshness for requests. Push a revocation, never a grant. A stale grant hides a button the user can use, which is annoying. A stale revocation shows content or controls the user has lost, which can be a breach. Consistency tokens keep checks on replicas for old content and pay for a fresher, slower read only on fresh content (the leader, in this model). Their cost is plumbing: every content write gets a token, the token is stored with the content, and every read passes it on. Hiding a control removes the temptation to click; disabling it with a reason ("Only owners can share") says why, which can save a support ticket. Hidden controls suit actions people never have; disabled controls suit ones they could get by asking.

**Model limits:** one check per action with no conditions (time, labels, IP), no exclusions or deny rules, fixed round-trip and replica latencies, a replica lag drawn from one seeded distribution, revocations that remove all of a user's access to the document at once, and no caching of group membership on the server (Zanzibar's Leopard index is what makes deep groups cheap there).

## How it's done in production

- [Zanzibar: Google's consistent, global authorization system](https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/): relationship tuples, usersets, zookies and the new enemy problem
- [AuthZed: new enemies](https://authzed.com/blog/new-enemies) and [SpiceDB API consistency](https://authzed.com/docs/spicedb/concepts/consistency): ZedTokens and when to ask for full consistency
- [OpenFGA concepts](https://openfga.dev/docs/concepts), [consistency](https://openfga.dev/docs/interacting/consistency) and [relationship queries](https://openfga.dev/docs/interacting/relationship-queries): check, batch check and list-objects
- [Cedar policy language](https://www.cedarpolicy.com/): attribute and role policies as code, analysable before deploy
- [OWASP authorization cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [broken access control](https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/): deny by default and enforce on the server

## Interview angle

1. Why are role checks in the bundle not enough for a sharing product? *Hint:* Sharing is per object; on one folder screen roles guessed 80.2 of 200 buttons wrong. *Follow-up:* Where do roles still fit?
2. How would you decide 200 buttons on one screen? *Hint:* One batched check or permissions in the list response, not 200 requests taking 2789 ms. *Follow-up:* What does embedding permissions in the list cost you later?
3. What is the new enemy problem? *Hint:* A check at a stale snapshot misses a revocation that happened before new content was written. *Follow-up:* How does a consistency token fix it without reading the leader every time?
4. Should a client cache permission decisions? *Hint:* Yes, briefly; a five-minute cache left controls up 73.2 s on average after a revocation. *Follow-up:* What would you push to open tabs instead?
5. Hide or disable a control the user may not use? *Hint:* Hide actions they can never have, disable with a reason the ones they could request. *Follow-up:* How do you test both states?
6. Why does folder depth make checks slower? *Hint:* Each level adds tuple reads, 13 at depth 1 and 55 at depth 8, unless a batch shares results. *Follow-up:* How do group indexes help?
7. Who enforces access, the UI or the server? *Hint:* The server, on every read and write; the UI only predicts the answer. *Follow-up:* What about realtime pushes that carry content?
8. RBAC, ABAC or relationships for a new product? *Hint:* Relationships for sharing graphs, attributes for conditions, roles for coarse admin rights. *Follow-up:* How do you migrate from roles without a big-bang rewrite?

## Red flags

- Deciding buttons from a role claim in the token when sharing is per object
- One permission request per control on a list screen
- Caching allow decisions for minutes with no revocation push
- Realtime events that carry content to every subscriber without a fresh check
- Treating a hidden button as access control
- Checking authorization on a replica with no consistency token after a revocation

## Challenges

1. **`checkBatch`**: answer view, edit, share and delete checks written as `doc:x1#edit@user:ana` against tuples written as `folder:f#editor@group:eng#member`. Follow parents, nested groups and implied relations (owner implies editor implies viewer), survive group cycles without caching a wrong answer, and look up each object and relation at most once per batch, reporting how many lookups you made.
2. **`staleDecisions`**: replay grants, revokes and button renders through a client decision cache with a time-to-live, and report the times a button was shown although access had been revoked, or hidden although it had been granted. With `pushRevokes`, a revoke clears that person's cached decisions for that object only.

```bash
npx vitest run --config vitest.challenges.config.ts 96-authorization-in-the-ui
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-21/96-authorization-in-the-ui).

## Go further

- [Chapter 46](../../part-13/46-query-cache-and-invalidation/) (query cache and invalidation): the same freshness questions for data
- [Chapter 73](../../part-17/73-oauth-oidc-pkce-for-spas/) (OAuth, OIDC and PKCE for SPAs): what the token can and cannot tell the UI
- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): the channel that pushes revocations
- [Chapter 48](../../part-13/48-url-state-and-deep-linking/) (URL state and deep links): a shared link opened by someone without access
