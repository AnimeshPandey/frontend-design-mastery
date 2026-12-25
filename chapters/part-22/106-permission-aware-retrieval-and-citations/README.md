# 106 · Permission-Aware Retrieval and Citations

> Level: L6 · Part 22 · Builds on: 96, 92, 13

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/106-permission-aware-retrieval-and-citations/). Bug cases on this topic: [RAG on Your Design System Docs](https://frontendcasebook.com/rag-on-your-design-system/).
<!-- casebook:end -->

## The problem

A company assistant answers questions from 20,000 internal documents. Each document is shared with one or two of 39 teams, or with all staff; each of 2,000 people is in one to three teams. The assistant retrieves the 10 most relevant documents, writes an answer from them and cites a quote for each sentence. Three things went wrong in the first version:

- **It retrieved without permissions.** For broad questions, most matching documents belong to other teams, so 100.0% of answers cited at least one document the asker could not open, often with a quote from it. Dropping those documents after taking the top 10 stopped the leaks but kept only 20.0% of the relevant documents the asker may open, and 67.3% of answers rested on fewer than 3 documents.
- **Its index learned about permission changes every 6 hours.** When someone left a team, the index still believed they belonged to it, and 85 of every 10,000 answers cited a document they had just lost access to.
- **It trusted the model's citations.** 246.5 of every 1,000 sentences carried a citation that did not support them: a quote from a different document, a number that differed from the quote, or a quote the model invented.

**Permission-aware retrieval** means the assistant never sees what the asker cannot open, so it cannot repeat it. **Citation verification** means every citation the person sees has been checked against its source.

## How it works

![Diagram: filter in the index, then check what you cite, then verify the quote](diagram.svg)

**Apply permissions where ranking happens.** `retrieve` answers 2,000 broad questions, each matching 200 documents, in four ways, and `where` scores them:

- **No permission check** cites a document the asker cannot open in 100.0% of answers.
- **Post-filtering the top 10** (take the 10 best, drop what the asker cannot open) is safe but keeps 20.0% of what they may open. Most of the top 10 were other teams' documents.
- **Post-filtering the top 50** recovers 87.9%, for 50 permission checks per question. OpenFGA calls this "search, then check", and suggests it when searches return few results or users can open most of what matches.
- **Pre-filtering inside the index**, with each document's groups stored beside it and the asker's groups as a query filter, keeps 100.0% with no checks at query time. Vector databases and search engines support this as metadata filters or document-level security. It is the right choice when users can open only a small share of the corpus, as in OpenFGA's Google Drive example.

**Keep the index's copy of permissions fresh, and check what you cite.** Pre-filtering moves permissions into the index, so they can be stale, the cause of chapter 96's new-enemy problem. `stale` replays a day of 10,000 questions while 150 people leave a team:

- **Syncing every 6 hours** cited a document the asker had just lost access to in 85 of 10,000 answers.
- **A change feed** that updates the index within 60 seconds cut that to 1.
- **Checking the cited documents live** against the permission service, one batch check per answer, cut it to 0 for 15 ms an answer. That is OpenFGA's local-index option: filter by a copy, then check the final results against the source of truth.

**Verify every citation before showing it.** `answers` builds 2,000 answers with a quoted citation per sentence. 24% of citations do not support their sentence, and 14% support it but quote it reformatted or paraphrased. `verify` compares four checks:

- **Trusting every citation** shows 246.5 unsupported sentences per 1,000 as cited.
- **Checking that the cited source was in the context** catches only citations to documents the model never saw: 197.4.
- **Requiring the quote to appear exactly** misses 60.0, the sentences whose numbers differ from their quote, and flags 143.8 supported sentences because the model changed case or spacing or paraphrased the quote.
- **Normalising the quote** (case, whitespace, curly quotes) **and requiring the sentence's numbers to appear in it** misses 0.0 and flags 39.5, the paraphrased quotes.

Anthropic's citations API returns the quoted text and its location in the document, and guarantees the location is valid. That removes invented quotes and quotes credited to the wrong document, but not the number check: a real quote can still sit beside a sentence that misstates it.

## The code

- [`corpus`, `readable`, `queries`, `WHERE`, `retrieve`, `where`](permission-aware-retrieval-and-citations.ts): where permissions apply during retrieval
- [`removals`, `SYNC`, `stale`](permission-aware-retrieval-and-citations.ts): a stale copy of permissions in the index
- [`answers`, `normalise`, `numbersIn`, `VERIFY`, `passes`, `verify`](permission-aware-retrieval-and-citations.ts): checking citations against their sources

## Run it

```bash
npx tsx chapters/part-22/106-permission-aware-retrieval-and-citations/demo.ts
npx vitest run 106-permission-aware-retrieval-and-citations
```

<!-- demo-output:start -->
```text
MODEL: an assistant answering over 20,000 company documents shared with 39 teams or all staff (10%); 2,000 people in 1-3 teams; each answer uses the top 10 documents
[1/3] 2,000 broad questions, each matching 200 documents; most of them belong to teams the asker is not in
where permissions apply                       answers citing a document the asker cannot open  relevant documents the asker may open, in the top 10  answers with fewer than 3 documents  permission checks per question
--------------------------------------------  -----------------------------------------------  ----------------------------------------------------  -----------------------------------  --------------------------------
no permission check                           100.0%                                           20.0%                                                 0.0%                                 0
top 10, then drop what the user cannot open   0.0%                                             20.0%                                                 67.3%                                10
top 50, then drop what the user cannot open   0.0%                                             87.9%                                                 0.1%                                 50
filter by the user's groups inside the index  0.0%                                             100.0%                                                0.0%                                 none, the index holds the groups
[2/3] Filtering inside the index for a day: 10,000 questions; 150 people leave a team at random times
how the index learns about changes                  answers citing a document the asker can no longer open, per 10,000  added time per answer
--------------------------------------------------  ------------------------------------------------------------------  ---------------------
index synced every 6 hours                          85                                                                  0 ms
index synced from a change feed within 60 seconds   1                                                                   0 ms
synced every 6 hours, cited documents checked live  0                                                                   15 ms
[3/3] 2,000 answers with a cited quote per sentence; 24% of citations do not support their sentence, 14% support it but are reformatted or paraphrased
check before showing a citation                                         unsupported sentences shown as cited, per 1,000  supported sentences flagged, per 1,000
----------------------------------------------------------------------  -----------------------------------------------  --------------------------------------
trust every citation                                                    246.5                                            0.0
the cited source was in the context                                     197.4                                            0.0
the quote appears exactly in the cited source                           60.0                                             143.8
the normalised quote is in the source and holds the sentence's numbers  0.0                                              39.5

RESULT: with no check, 100.0% of answers cited a document the asker cannot open; dropping those from the top 10 left 20.0% of the relevant documents they may open and 67.3% of answers with fewer than 3; the top 50 recovered 87.9% for 50 checks a question, and filtering inside the index 100.0%
        an index synced every 6 hours cited a document the asker had just lost access to in 85 of 10,000 answers, a change feed in 1, and checking the cited documents live in 0 for 15 ms an answer
        trusting citations showed 246.5 unsupported sentences per 1,000 as cited; checking the quote exactly caught all but 60.0 but flagged 143.8 supported ones; normalising the quote and checking the sentence's numbers missed 0.0 and flagged only the 39.5 paraphrased quotes
```
<!-- demo-output:end -->
## Trade-offs

Pre-filtering needs the index to store every document's permissions and a pipeline to keep them current; with nested groups and inherited folders, that copy is a second authorization system to keep correct. Post-filtering keeps one source of truth but costs checks per question and returns thin answers when access is narrow. A live check of cited documents adds latency to every answer and load on the permission service, though one batch per answer is cheap. Strict citation checks hide some correct answers: paraphrased quotes get flagged, so the interface should show a flagged citation as unverified rather than drop the sentence.

Permission-aware retrieval only enforces the permissions that exist. Documents shared with everyone by mistake, **oversharing**, become easy to find the day an assistant arrives. Microsoft's guidance for Copilot is to review sharing first and to hide high-risk sites from company-wide discovery without changing their permissions.

**Model limits:** permissions as flat team membership with no nesting or deny rules; relevance as a fixed score with no embeddings; a permission check that takes 15 ms whatever its size; citations generated with fixed error rates; quotes compared as text, with no check that the sentence's meaning follows from the quote; the model's own answer text never leaks anything it did not retrieve.

## How it's done in production

- [Microsoft: get ready for Copilot with SharePoint Advanced Management](https://learn.microsoft.com/en-us/sharepoint/get-ready-copilot-sharepoint-advanced-management): oversharing, site attestation and data access governance reports
- [Microsoft: restricted content discovery](https://learn.microsoft.com/en-us/sharepoint/restricted-content-discovery): hiding a site from Copilot and company-wide search without changing who can open it
- [OpenFGA: search with permissions](https://openfga.dev/docs/interacting/search-with-permissions): search then check, a local index fed by a change feed, or listing allowed objects first
- [Elastic: document and field level security](https://www.elastic.co/docs/deploy-manage/users-roles/cluster-or-deployment-auth/controlling-access-at-document-field-level): restricting which documents a role's searches return
- [Pinecone: filter by metadata](https://docs.pinecone.io/guides/search/filter-by-metadata): pre-filtering a vector search
- [Zanzibar](https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/) and [AuthZed on the new-enemy problem](https://authzed.com/blog/new-enemies): why a stale copy of permissions leaks
- [Anthropic: citations](https://platform.claude.com/docs/en/build-with-claude/citations): cited text with character, page or block locations that are guaranteed to be valid
- [Enabling LLMs to generate text with citations (ALCE)](https://arxiv.org/abs/2305.14627): even the best models lacked complete citation support half the time on one dataset

## Interview angle

1. Why is filtering the top 10 by permission not enough? *Hint:* It is safe but kept 20.0% of the relevant documents the asker may open, and 67.3% of answers had fewer than 3. *Follow-up:* When is post-filtering the right choice?
2. Where would you put permissions in a retrieval pipeline? *Hint:* Inside the index as a filter when users can open a small share of the corpus; it kept 100.0% with no checks per question. *Follow-up:* What has to be true of the index's copy of permissions?
3. What does a stale copy of permissions in the index leak? *Hint:* An index synced every 6 hours cited a document the asker had just lost access to in 85 of 10,000 answers. *Follow-up:* How does a change feed help, and what does it not fix?
4. Why check cited documents live if the index already filters? *Hint:* One batch check per answer cut leaks to 0 for 15 ms. *Follow-up:* What do you show if a check removes a cited document?
5. How would you verify a citation? *Hint:* The normalised quote must be in the source and contain the sentence's numbers: 0.0 missed against 246.5 trusting the model. *Follow-up:* What does an exact match get wrong?
6. Do built-in API citations remove the need for checks? *Hint:* They guarantee a valid location, not that the sentence says what the quote says. *Follow-up:* Which check still matters?
7. What does an assistant do to oversharing? *Hint:* It makes every document shared too widely easy to find. *Follow-up:* What would you do before launch?
8. How does the front end show citations people can trust? *Hint:* Link each sentence to its quote in the source, highlight it, and mark unverified ones. *Follow-up:* What happens when the user cannot open the source?

## Red flags

- Retrieval with no permission filter, relying on the prompt to keep secrets
- Filtering only after the top k with a small k
- Permissions copied into the index with no change feed or freshness metric
- Citations rendered without checking the quote against the source
- Exact-match quote checks that flag every reformatted quote
- Launching an assistant before reviewing what is shared with everyone

## Challenges

1. **`permittedTopK`**: fetch result pages in order and check each page with one batch call, until `k` documents are allowed, results run out (an empty page) or `maxPages` pages (5 by default) have been fetched. Never check or return a document twice when pages overlap, and skip the call when a page holds only documents already seen. Return the allowed ids, the pages fetched, the batch calls made and whether the result is complete.
2. **`verifyCitations`**: for each sentence, check each citation: the source must exist and the normalised quote (case, whitespace, curly quotes, dashes and thousands separators) must appear in the normalised source. Every standalone number in the sentence must appear in a quote that was found. Report problems in citation order, then numbers; a sentence with no citations has the single problem `no citation`. A sentence is supported when at least one quote was found and no number is missing.

```bash
npx vitest run --config vitest.challenges.config.ts 106-permission-aware-retrieval-and-citations
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-22/106-permission-aware-retrieval-and-citations).

## Go further

- [Chapter 96](../../part-21/96-authorization-in-the-ui/) (authorization in the UI): relationship-based permissions, batch checks and consistency tokens
- [Chapter 92](../../part-20/92-agent-ui-security-and-evals/) (agent UI security and evals): what a model can leak through what the interface renders
- [Chapter 13](../../part-03/13-typeahead/) (typeahead): debounce, abort and a cache so racing search requests never paint stale results
- [OpenFGA: ListObjects](https://openfga.dev/docs/getting-started/perform-list-objects): listing what a user may open before searching
