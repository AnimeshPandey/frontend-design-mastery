# Interview 28 · Design an enterprise AI search assistant

> 45-minute frontend system design mock. Level: L6. Chapters: 96, 105, 106, 111.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Sources, permissions model, who asks, answer format, citations, tenants, latency target |
| Estimate | 5 | Documents per tenant, questions per day, tokens per answer, permission changes per hour |
| API and client model | 5 | Ask, stream, citation and feedback endpoints; client answer and source state |
| Component tree | 10 | Search box, streaming answer, citation chips, source panel, feedback, admin view |
| Deep dives | 15 | Permission-aware retrieval, citation checks, context and caching, the gateway |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. Which sources? → Wiki, shared drives, tickets, chat and the CRM, each with its own permissions.
2. Who can see what? → Each source keeps its own groups and per-document sharing; people change teams every week.
3. Who asks? → Every employee, from the product's search box and a side panel in other apps.
4. What does an answer look like? → A short answer with numbered citations, and the source documents beside it.
5. What must never happen? → An answer that uses or cites a document the asker cannot open.
6. How fresh must it be? → A document shared or unshared should be reflected within minutes.
7. How many tenants? → Thousands of companies, each with its own index and keys.
8. How fast? → First words within about a second; the full answer within a few seconds.
9. Are answers saved? → Conversations are kept for 30 days and can be shared, and sharing must re-check permissions.
10. Which devices? → Desktop and mobile web.

## Client-cost estimate

- **Index:** a large tenant has 20 million documents and about 200 million chunks; a question retrieves the top 50 candidates.
- **Questions:** 100,000 a day for a large tenant, peaking at 30 a second; each answer uses about 8,000 input tokens and 400 output tokens.
- **Permissions:** thousands of group changes an hour across sources, synced by change feeds.
- **Stream:** an answer arrives as 100-300 events; the client renders citations as they complete.
- **Sources panel:** up to 10 documents, each with a highlighted quote and a link that opens in the source app.

## API and client model

- `POST /ask` takes the question, conversation id and scope (all sources or some) and returns a run id.
- `GET /ask/{runId}/events` streams the answer: text deltas, citation events with document id and quote, and a final event with usage.
- `GET /documents/{id}/preview?quote=…` returns a snippet, only if the asker may open the document.
- `POST /answers/{id}/feedback` records a rating, a reason and which citation was wrong.
- `POST /conversations/{id}/share` shares a conversation; recipients see only answers whose sources they can open.
- Client state: the conversation (questions, answers as segments, citations by number), source previews by document id, stream status, and feedback per answer.

## Component tree

```text
AssistantShell (tenant, scope, conversation list)
  AskBox (question, scope chips, keyboard shortcuts)
  AnswerStream (reducer over stream events; text segments with citation markers)
    CitationChip (number, source icon, verified or unverified state)
  SourcePanel (cited documents, highlighted quotes, open-in-source links)
  FeedbackBar (rating, reason, wrong-citation picker)
  ShareDialog (recipients, warning when some answers will be hidden)
  AdminView (sources, sync status, oversharing report)
```

## Deep dives

- [106 permission-aware retrieval and citations](../chapters/part-22/106-permission-aware-retrieval-and-citations/): with no check, 100.0% of answers cited a document the asker cannot open; dropping those from the top 10 left 20.0% of the relevant documents, the top 50 recovered 87.9%, and filtering inside the index 100.0%; an index synced every 6 hours cited a just-revoked document in 85 of 10,000 answers, a change feed in 1 and a live check in 0; checking quotes exactly flagged 143.8 supported sentences per 1,000, normalising quotes and checking numbers only 39.5. So retrieval filters by the asker's groups inside the index, cited documents are checked live before the answer shows, and each citation is verified against its quote.
- [96 authorization in the UI](../chapters/part-21/96-authorization-in-the-ui/): one check per item is right but took 2789 ms for 200 items while one batch took 86 ms, and a consistency token leaked none of 400 revocations. So the live check of cited documents is one batched call that carries a consistency token.
- [105 context engineering and prompt caching](../chapters/part-22/105-context-engineering-and-prompt-caching/): a stable prefix read 75.4% from the cache at $318 per 1,000 conversations, against $1038 with the time at the top of the prompt; summaries for the rest answered 86.4% at $118 per 1,000 questions instead of $548 for sending everything. So the system prompt and tool definitions form a stable cached prefix, and retrieved chunks are ranked and summarised to a token budget.
- [111 the model gateway](../chapters/part-22/111-the-model-gateway/): a token bucket per tenant refused 0 of other tenants' requests while one tenant flooded the provider; falling back to a second provider failed 4 requests instead of 529; flushing each event showed the first token after 0.94 s instead of 5.47 s behind a buffering proxy. So every call goes through a gateway with per-tenant token buckets, fallbacks and unbuffered streaming.

## Accessibility and security

The answer streams into a live region that announces only completed sentences, and each citation is a link with the document's title, not just a number. Keyboard users move between citations and the source panel without the pointer. Permissions are checked on the server at retrieval, at citation and again when a conversation is shared; the client never receives text from a document the asker cannot open. Model output renders through an allowlist, and links in answers open only to the tenant's own sources. The admin view reports documents shared with everyone, which is where oversharing comes from.

## Wrap

Filter retrieval by permissions inside the index, check cited documents live with a batched, consistent call, and verify each citation's quote; keep a stable cached prefix and pack context to a budget; send every call through a gateway with per-tenant limits, fallbacks and unbuffered streams. Watch first-token time, answers with unverified citations, permission leaks found by sampling, cache read share, and cost per tenant.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Streams an answer with citations that render as they complete and link to the source.
- **Senior:** Explains why filtering the top 10 after retrieval leaves thin answers, and filters in the index instead.
- **Senior:** Keeps first-token time under a second through every proxy.
- **Staff:** Designs permission freshness end to end: change feeds, live checks on citations and consistency tokens.
- **Staff:** Defines citation verification and what the UI shows for an unverified citation.
- **Staff:** Plans cost: cached prefixes, context budgets and per-tenant limits in a gateway.
- **Principal:** Sets the policy for oversharing: what the assistant may surface even when a document is technically shared.
- **Principal:** Decides what is evaluated before each prompt or model change, and who signs off.
- **Principal:** Chooses which sources to index and which to search live, and how tenants' data stays separate.

## Red flags

- Retrieving across all documents and filtering the answer afterwards
- Citations that are only model text, never checked against a quote
- Permissions synced once a night
- A different system prompt per request because it starts with the time
- Provider keys or prompts in the browser
- Sharing a conversation without re-checking the recipient's access

## Follow-ups

1. How would you show an answer when the best source is one the asker cannot open?
2. How do you evaluate answer quality per source and per tenant?
3. What changes if the assistant can act, not just answer?
4. How do you handle a question in one language over documents in another?
5. How would you let admins exclude a source or a folder?
6. What would you build first with one quarter and three engineers?
