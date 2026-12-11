# Level expectations

The same 45-minute prompt is asked at every level. What changes is the scope of a good answer: a Senior answer designs the feature well, a Staff answer designs it so other teams can build on it and operate it, and a Principal answer decides whether this is the right thing to build and how the organisation will live with it. Each mock ends with a **Level expectations** section that applies this rubric to its prompt.

A higher level includes the level below it. A Staff candidate who skips the Senior basics, such as cancelling stale requests or reserving image space, does not pass as Staff.

## By interview step

| Step | Senior adds | Staff adds | Principal adds |
|------|-------------|------------|----------------|
| Clarify | Asks about devices, data sizes, offline, accessibility and realtime before drawing | Asks who else consumes this: other teams, other clients, the platform it runs on | Asks why now, what success is worth, and what the organisation already owns that overlaps |
| Estimate | Turns the answers into numbers: DOM nodes, requests per minute, bytes, long tasks | Turns them into budgets that other teams can be held to, with the metric that enforces each | Turns them into cost: infrastructure, team time and the price of being wrong |
| Design | A component tree, data flow, API shape and cache keys that work for this feature | Seams and contracts: what is a shared package, what is owned by whom, what can change without coordination | Two or three options with their cost over time, a recommendation and what would change the decision |
| Deep dive | Correct mechanics with numbers from a chapter demo: races, virtualization, hydration, invalidation | Failure modes at scale and in operation: rollout, migration, observability, fallbacks | Where the design will hurt in two years and which fitness function or review catches it early |
| Wrap | Bottlenecks, accessibility, security and the metrics to watch | The rollout plan, the dashboards and the alerts, and who is paged | The decision record: what was chosen, what was rejected and why, and when to revisit |

## Green and red signals

**Senior**

- Green: quotes a number they ran ("1,000 renders against 7 with memoization") rather than "it is faster"
- Green: names the failure before the fix: stale responses, layout shift, focus loss, unbounded memory
- Red: draws boxes with no data flow, cache keys or API shapes
- Red: treats accessibility and security as a closing sentence

**Staff**

- Green: names the contract between teams (a package API, an event schema, a URL format) and how it is versioned
- Green: plans the rollout as part of the design: flags, canaries, migration steps and the metric that stops it
- Red: designs a platform for one feature, or a feature that only its author can change
- Red: no answer to "how would you know it broke in production?"

**Principal**

- Green: compares options by total cost over time, including the cost of reversing the decision
- Green: separates what must be decided now from what can wait for data
- Red: picks a technology before stating the problem it solves
- Red: a design that needs every team to change at once

## How to use it

Run the mock at your target level. After the time box, score each step against the row above: one point if you covered your level's column, half a point if you covered only the level below. A pass is 4 of 5 steps at your level. The follow-ups at the end of each mock are a good way to probe the next level up.
