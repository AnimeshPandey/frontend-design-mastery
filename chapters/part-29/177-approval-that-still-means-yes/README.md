# 177 · An Approval That Still Means Yes

> Level: L6 · Part 29 · Builds on: 109, 158

## The problem

**Design round.** An agent can issue refunds, and large ones need a person to approve them. Design the approval.

Questions worth asking first: who may approve, and may that be the person who asked? What can change between the yes and the run? What happens when the run fails half way? Who needs to see the history a year from now?

The first version most teams write is a flag: the request is marked approved, and the worker runs it. The flag does not say what was approved. The arguments can change afterwards, a double click runs it twice, it still works next week, and the order it referred to may already have been refunded by someone else.

## How it works

![Diagram: show the person the exact action, then bind their yes to a digest of it, then check again at run time, then apply one key once](diagram.svg)

The proposal holds the tool, its arguments, the target record and the version of that record. The server works out the target from the arguments and reads the version itself, since an agent that supplies them could name a record that never changes. It keeps its own copy and writes it in a canonical form, with keys sorted, so that equal values give equal text whatever the key order. The digest of that text names the action. The approval stores who said yes to which digest.

At run time the server checks everything again:

| Check | What it stops |
|---|---|
| The digest of what is about to run matches | Arguments changed after the yes |
| Not expired | A yes used days later |
| Approver is not the requester and may still approve | Self approval, and someone who has since left |
| Record version unchanged | Acting on a state the person never saw |
| The approval id is the key of the effect | Double clicks and retries after a lost reply |

One case needs care. If a run started and nothing came back, the effect may or may not exist. The request stays `running`, and the retry first asks the target what it did with that key. If it applied it, the stored result is returned, even though the record has since changed because of it. If it did not, every check runs again before another call.

## The code

[`approval-that-still-means-yes.ts`](approval-that-still-means-yes.ts) has the canonical form, the flag version, the bound version and a pretend shop that can lose a reply.

## Run it

```bash
npx tsx chapters/part-29/177-approval-that-still-means-yes/demo.ts
npx vitest run chapters/part-29/177-approval-that-still-means-yes
```

<!-- demo-output:start -->
```text
one refund of 40, proposed by lee, approved, then run
what happens                  a flag        a bound approval                    
----------------------------  ------------  ------------------------------------
approved and run once         paid 40       paid 40                             
amount changed after the yes  paid 4000     refused: changed after approval     
run button pressed twice      paid 40 + 40  paid 40                             
reply lost, run again         paid 40 + 40  paid 40                             
run an hour later             paid 40       refused: expired                    
requester approves it         paid 40       refused: own request                
order changed since review    paid 40       refused: record changed since review
approver left the team        paid 40       refused: approver lost the right    

RESULT: A flag records that somebody said yes. It does not record to what, for how long or how often.
        Bind the yes to one exact action, check it again when you run it and give the effect a key.
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Approve each action | The person sees exactly what runs | Slow, and people start clicking without reading |
| Approve a policy, such as refunds under 50 | Fast, fewer interruptions | Needs limits and a total cap, or many small actions add up |
| Short expiry | Little time to change the world | More requests to redo |
| Check the record version | No action on stale facts | Unrelated edits also send it back |
| Two approvers | One mistaken person is not enough | Waiting, and more to build |

**Model limits:** the code runs in one process and each call finishes before the next. In a real service the move from `approved` to `running` is a conditional update, so that only one worker claims it. The version check here happens just before the call. The system that changes the record should check the version again in the same transaction, as with `If-Match` over HTTP. Targets often keep idempotency keys for a limited time (Stripe removes them once they are at least 24 hours old and then treats a reuse as new), so stop retrying well before that and give the request to a person. The requests also need to be stored, with every decision kept for audit.

## How it's done in production

- [OWASP: transaction authorization](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) asks that people can see the data they are authorising, that changed data cancels the authorisation, and that each one expires and is accepted once. Checked 2026-12-28.
- [OWASP: excessive agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/) recommends human approval for high impact actions, with authorisation enforced in the downstream system and not left to the model. Checked 2026-12-28.
- [Model Context Protocol: tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) says there should always be a person able to deny a tool call, and that clients should show the inputs first. Checked 2026-12-28.
- [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests) says keys are removed once they are at least 24 hours old. Checked 2026-12-28.
- [RFC 8785: JSON Canonicalization Scheme](https://www.rfc-editor.org/rfc/rfc8785) is an informational standard for a canonical form that sorts property names. The function here follows the same idea. Checked 2026-12-28.

## Interview angle

1. What exactly does the person approve? *Hint:* say what is stored beside the yes. *Follow-up:* what do you show them on a phone?
2. The agent edits the amount after approval. What happens? *Hint:* compare at the moment of running. *Follow-up:* what if only the order of the keys changed?
3. The payment call times out. Do you retry? *Hint:* ask who can know whether it happened. *Follow-up:* what if the provider has no idempotency key?
4. Why should an approval expire at all? *Hint:* list what can change while it waits. *Follow-up:* how long, and who decides?
5. Should the requester be able to approve it? *Hint:* think about what the second person is for. *Follow-up:* what if the requester is an agent acting for a manager?
6. Approvers click yes to everything. What do you change? *Hint:* count the requests each person sees in a day. *Follow-up:* what would you approve automatically?
7. How do you split 4000 into approvals that need no person? *Hint:* limits on one action are not enough. *Follow-up:* what total do you cap, and over what period?
8. What do you record for a later audit? *Hint:* someone must rebuild the decision later. *Follow-up:* who can read those records?

## Red flags

- A boolean `approved` on the request and nothing about what was approved.
- Letting the model report that the user agreed.
- Taking the action to run from the client at run time without comparing it with what was approved.
- No expiry, so an old yes can be used at any time.
- A retry that creates a new key each time.
- Showing a summary written by the model in place of the real arguments.

## Challenges

1. **`changedFields`**: takes two JSON objects. Return the dotted path of every value that was added, removed or changed, with keys in sorted order at each level, so a reviewer can see what moved. Compare arrays by index. List an added or removed object once, by its own path, and list an object that became an array at that path.
2. **`enoughApprovals`**: takes the requester, the digest under review, a list of `{ approver, digest }` and the number needed. Return `true` when at least that many different people, other than the requester, approved that digest.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/177-approval-that-still-means-yes).

## Go further

Chapter 109 covers what an agent may do on someone's behalf. The Casebook's guide on [human approval](https://frontendcasebook.com/guides/ai/human-approval/) covers the product side of asking.
