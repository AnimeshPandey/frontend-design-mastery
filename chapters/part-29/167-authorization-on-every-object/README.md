# 167 · Authorization on Every Object

> Level: L5 · Part 29 · Builds on: 96, 161

## The problem

A documents product serves several customers from one API. Every route checks that the caller is signed in, and the list shows each customer only their own documents. In testing it all looks right.

The demo then calls every route that takes an id, as every user, with every id. The API that stops at "signed in" hands out another organisation's document 72 times, changes or deletes one in 96 calls, and lets a request body move a document to another organisation 48 times.

## How it works

![Diagram: who is calling, then may they see it, then may they do it](diagram.svg)

Signing in answers who is calling. It says nothing about which objects they may touch. That second question has to be asked for every object, on every route, on the server.

1. **Write the policy once.** `can` takes a person, an action and a document, and refuses whatever it does not allow by name, an unknown role or action included.
2. **Load through the check.** In `createApi` every route that takes an id uses the same function, so a new route cannot forget it.
3. **Hide what may not be seen.** A hidden document gets 404, the same as a missing one, so ids cannot be probed. A document the caller may read and may not change gets 403.
4. **Choose the writable fields.** The owner and the organisation are never copied from a request body. Every field that is accepted has its type and value checked, and one bad value saves nothing.
5. **Check the whole batch first.** One refused id and nothing is deleted.

With these, the same 432 calls read nothing from another organisation, change nothing there, and change nothing the policy forbids inside the caller's own. A viewer who asks for another organisation's document gets 404 where the first API answered 200.

## The code

- [`can`](authorization-on-every-object.ts): the policy
- [`createNaiveApi`](authorization-on-every-object.ts): signed in is enough, with four common mistakes
- [`createApi`](authorization-on-every-object.ts): loads every object through the policy

## Run it

```bash
npx tsx chapters/part-29/167-authorization-on-every-object/demo.ts
npx vitest run chapters/part-29/167-authorization-on-every-object
```

<!-- demo-output:start -->
```text
Every route that takes an id, every actor, every id
what happened                                   signed in is enough  checked per object
----------------------------------------------  -------------------  ------------------
calls made                                      432                  432               
reads of another organisation                   72                   0                 
calls that changed another organisation         96                   0                 
documents moved to another organisation         48                   0                 
calls that did what the policy forbids at home  78                   0                 

RESULT: A north viewer asks for a south document: signed in is enough answers 200,
        checked per object answers 404, the same as for an id that does not exist (404).
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Check in each route | Easy to start | One forgotten route is enough |
| One load function for all routes | A single place to test | Every query must go through it |
| Row level security in the database | Holds even when a query forgets the filter | Rules live in two places, and some roles skip them |
| A policy service | One policy for many services | A network call, and one more thing that can fail |
| 404 for hidden objects | Ids cannot be confirmed | Harder to explain to a confused user |

**Model limits:** the data is invented and held in memory, with three organisations and three roles. Real products add sharing, groups and objects inside objects, and the check has to follow those links too. Unguessable ids make guessing harder and do not replace the check.

## How it's done in production

- The policy is checked on every request on the server. Buttons hidden in the page are a courtesy to the user.
- Access is refused unless a rule grants it, including for new routes and new actions.
- Queries are scoped to the caller's organisation where they are written. A forgotten check then cannot reach another organisation, although it can still expose a colleague's draft.
- PostgreSQL row level security can enforce this in the database. Superusers and roles with `BYPASSRLS` always skip it, and table owners normally do, so the application should not connect as any of them.
- Tests call each route as the wrong user and expect a refusal. OWASP asks for tests like these.
- Bulk and export routes get the same check for every item.
- The fields that are returned are chosen too. A caller who may read an object may not need every field of it.
- Administrative routes are checked for the role on their own, whatever their address looks like.

Sources, checked 28 December 2026: [OWASP API1: broken object level authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/), [OWASP API3: broken object property level authorization](https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/), [OWASP API5: broken function level authorization](https://owasp.org/API-Security/editions/2023/en/0xa5-broken-function-level-authorization/), [OWASP authorization cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html), [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html).

## Interview angle

1. A user changes the number in the address and sees someone else's invoice. What is missing? *Hint:* remember that they were signed in. *Follow-up:* how would you find every other route like it?
2. Why is hiding the button not enough? *Hint:* who else can send that request? *Follow-up:* what is the button for, then?
3. When do you answer 404 and when 403? *Hint:* what does each tell an attacker? *Follow-up:* what does support see?
4. Where should the organisation filter live? *Hint:* think about the next route someone writes. *Follow-up:* what does the database offer?
5. A client sends an extra field with an update and it is saved. Why, and what is the fix? *Hint:* look at how the body reaches the record. *Follow-up:* which fields are dangerous?
6. How do you check a request that names a hundred ids? *Hint:* checking the first is a known mistake. *Follow-up:* what if one of them is refused?
7. An agent calls your API for a user. What may it do? *Hint:* start from the user's own rights. *Follow-up:* how would you narrow them further?
8. How do you prove that a new route is covered? *Hint:* make the list of routes part of a test. *Follow-up:* what should happen to a route with no rule?

## Red flags

- An id from the request used to load a record with no check on the caller.
- A request body merged straight into a stored object.
- A rule that exists only in the client.
- A route that is allowed because nothing refused it.
- An application that connects to the database as the table owner and relies on row level security.
- Tests that only call routes as the right user.

## Challenges

1. **`canWithShares`**: it takes a person, an action, a document, a list of shares and the time. A share has `docId`, `userId` and `expiresAt`, and has expired once the time reaches `expiresAt`. Allow what `can` allows, and also reading while an unexpired share names this person and document. A share never allows a change.
2. **`findProbers`**: it takes log entries with `userId`, `id`, `status` and `at` in seconds, and then `{ windowSeconds, atLeast }`. Return, sorted, the users who got 404 for at least that many different ids within one window.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/167-authorization-on-every-object).

## Go further

- Read [chapter 161](../161-mcp-server-authorization/) for how a token carries who is calling, which is the first half of this.
- Add groups, and test a person who leaves one.
- Move the organisation filter into row level security and write a test that connects with the application's role.
