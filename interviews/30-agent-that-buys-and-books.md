# Interview 30 · Design an agent that buys and books for people

> 45-minute frontend system design mock. Level: L6. Chapters: 108, 109, 110.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | What it buys, which sites, spending limits, approvals, how long tasks run, accounts |
| Estimate | 5 | Tasks per day, steps per task, task duration, approvals per task, sites and APIs |
| API and client model | 5 | Task, events, approval and cancel endpoints; client task list and approval state |
| Component tree | 10 | Task composer, task list, live run view, approval sheet, receipts, settings |
| Deep dives | 15 | Durable runs, delegated authority and approvals, using sites and their tools |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. What can it do? → Book travel and restaurants, buy from known shops, and renew subscriptions.
2. Which sites? → Partner sites with APIs or declared tools, and other sites through a browser.
3. Whose accounts? → The person's own accounts with each site, connected once.
4. What are the limits? → A spending limit per task and per month, set by the person.
5. When does it ask? → Before paying, booking or sharing personal data, and whenever a price changes.
6. How long do tasks take? → From a minute to several days when waiting for prices or answers.
7. Where does it run? → On the server; the person follows it from the web app or mobile notifications.
8. Can it be stopped? → Yes, at any time; what it already booked is listed with how to undo it.
9. Is there a company version? → Yes: employees book within a travel policy, and managers approve exceptions.
10. What is recorded? → Every action, who authorised it, and the receipt.

## Client-cost estimate

- **Tasks:** 50,000 a day; each runs 10-80 steps and a few side effects.
- **Duration:** most finish in minutes; 30% wait for a person for hours or days.
- **Approvals:** about 0.4 per task; each must show exactly what will be paid or shared.
- **Events:** a task streams hundreds of events; the person may follow it from several devices.
- **Sites:** partner sites declare tools; the rest need a browser agent that reads the accessibility tree.

## API and client model

- `POST /tasks` takes the instruction, limits and accounts it may use, and returns a task id.
- `GET /tasks/{id}/events` streams steps, state snapshots and interrupts, resumable with `Last-Event-ID`.
- `GET /tasks?status=…` lists tasks across devices, including those waiting for the person.
- `POST /tasks/{id}/approvals/{approvalId}` approves or rejects one described action.
- `POST /tasks/{id}/cancel` stops the run and returns what was already done.
- Client state: tasks by id with status, the open task's events, pending approvals with their details, receipts, and limits.

## Component tree

```text
AgentShell (account, limits, notifications)
  TaskComposer (instruction, budget, accounts the task may use)
  TaskList (running, waiting for you, done; across devices)
  RunView (event reducer; steps, sites visited, current state)
  ApprovalSheet (what will happen, amount, site, data shared, expiry; approve or reject)
  Receipts (bookings and purchases with undo links)
  Settings (connected accounts, spending limits, which actions always ask)
```

## Deep dives

- [110 background agents and durable runs](../chapters/part-22/110-background-agents-and-durable-runs/): keeping runs in memory finished 82.3% and left 150 per 1,000 half done, retrying from the start redid 835 side effects per 1,000 runs, and idempotency keys brought that to 0; holding a worker through approvals lost 162 of 290 waits while parking the run lost none, and a notification cut the median from 1.63 to 0.41 hours. So tasks are durable runs with a journal, every payment and booking carries an idempotency key, and waits park the run and notify the person.
- [109 delegated authority for agents](../chapters/part-22/109-delegated-authority-for-agents/): with the user's own token 380 of 788 injected actions ran, while an exchanged token for the task ran 81 and binding it to the agent's key made a leaked token worth 0 API-minutes; asking only before consequential actions, showing what will happen, let 10 irreversible bad actions per 1,000 tasks run instead of 29 when asking before every write. So the agent exchanges for narrow, short-lived tokens per site and asks before payments with the exact amount, site and data.
- [108 apps that agents can use](../chapters/part-22/108-apps-that-agents-can-use/): accessibility-tree agents completed 70.1% of tasks when 15% of controls had no name, and declared tools completed 100.0% in 6.3 s against 66.9 s for screenshot agents; a signature over @authority, @method and @path for 60 s let in 0 replays. So the agent prefers partner tools, drives other sites through the accessibility tree, and signs its requests so sites can tell it from a scraper.

## Accessibility and security

The approval sheet reads the action as one sentence ("Pay €412 to Example Air for 2 tickets, sharing your name and passport number"), states the amount in the person's currency, and needs a deliberate action to approve; it never approves on a timer. Task progress and approval requests are announced, and every control works from the keyboard and screen readers. The agent never sees card numbers or passwords: payments go through the payment provider's own approval, and sign-ins through each site's own page. Instructions found on websites are data, never instructions: a page cannot widen the task, change the limit or approve anything.

## Wrap

Run tasks as durable runs with idempotency keys and parked waits; act with exchanged, narrow tokens and ask before consequential actions with exact details; prefer declared tools, drive other sites through the accessibility tree, and sign requests. Watch tasks finished, approvals per task and time to approve, duplicate charges (target zero), refused actions, and tasks stopped by the person.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Shows a live task with steps and a clear approval sheet, following it across devices.
- **Senior:** Explains why a booking must carry an idempotency key.
- **Senior:** Makes cancel work at any time and shows what was already done.
- **Staff:** Designs durable runs: journal, parked waits, notifications and deploys with tasks in flight.
- **Staff:** Designs delegated authority: token exchange per site, spending limits and per-action approvals.
- **Staff:** Chooses between declared tools, APIs and browser driving per site, and handles failures of each.
- **Principal:** Sets the policy for which actions the agent may take without asking, per country and per company.
- **Principal:** Decides liability and audit: who authorised each action, and how disputes are handled.
- **Principal:** Plans partner programmes so more sites declare tools and verify signed agents.

## Red flags

- A task that lives in a browser tab
- Retrying a purchase without an idempotency key
- The agent holding the person's password or card number
- "Allow the agent to continue?" approvals that do not say what will happen
- Following instructions found on a website
- No way to stop a task and see what it already did

## Follow-ups

1. How would you handle a price that changes between approval and payment?
2. What happens when a site's checkout changes while tasks are in flight?
3. How do you let a manager approve exceptions to a travel policy?
4. How would you test the agent against sites without buying anything?
5. What does the person see when a booking succeeded but the confirmation was lost?
6. What would you launch first, and on which sites?
