# Postmortem: <short description of what users saw>

- **Date of incident:** YYYY-MM-DD
- **Authors:** <names>
- **Status:** draft | reviewed | actions complete
- **Severity:** <your scale>

Blameless: describe what the system and the process allowed, not who made a mistake. Someone did something that seemed reasonable with what they knew, so the fix is in what they knew or what the system allowed.

## Summary

Two or three sentences: what broke, for whom, for how long, and how it was fixed.

## Impact

Numbers, not adjectives: users or sessions affected, failed requests or navigations, revenue or orders lost, error budget spent. Example: "44.2% of navigations in the 20 minutes after the deploy failed with a chunk-load error; 18% of the month's error budget was spent" (chapters 49, 56).

## Timeline

All times in one time zone. Include when the problem started, when it was detected, when someone started working on it, when it was mitigated and when it was resolved.

| Time | Event |
|------|-------|
| | |

Time to detect: … · Time to mitigate: … · Time to resolve: …

## Detection

How we found out: an alert, a customer or an engineer. If an alert fired, was it the right one and soon enough? A multi-window burn-rate alert paged 41 minutes into a 20% regression in chapter 56; a fixed threshold either pages constantly or misses slow drifts.

## Root cause and contributing factors

The technical cause, then the conditions that let it reach users: a missing check, a rollout with no gate, a dashboard nobody watched. Ask "why" until you reach something the team can change.

## What went well

What limited the damage: a flag that turned the change off, a canary that caught it at 1%, a clear runbook (chapters 50, 67).

## What was hard

Where people lost time: missing logs, alerts that did not group, unclear ownership (chapters 52, 86).

## Action items

Each action has an owner, a due date and, where possible, a fitness function that would have caught this incident (see [fitness-functions.md](fitness-functions.md)).

| Action | Type (prevent, detect, mitigate) | Owner | Due | Fitness function |
|--------|----------------------------------|-------|-----|------------------|
| | | | | |

## Decisions to revisit

Any ADR this incident calls into question, with a link, and whether its "Revisit when" trigger has fired.
