# 62 · Calendar Layout and Time

> Level: L5 · Part 15 · Builds on: 11, 34

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/62-calendar-layout-and-time/). Bug cases on this topic: [The 09:00 Meeting That Moved in March](https://frontendcasebook.com/recurring-event-dst-drift/).
<!-- casebook:end -->

## The problem

A calendar has two hard problems that look easy. The first is layout: a busy day view must place overlapping events side by side, and giving every event in an overlapping group its own column makes them unreadably thin. In the demo's day of 200 events, one column per event in a cluster makes the widest cluster 200 columns and the mean event 0.5% of the day's width, though at most 33 events ever overlap at one moment. The second is time: a meeting is "every weekday at 9:00 in New York", not "every 24 hours from an instant". Stored as one UTC instant plus 24 hours, a daily 9:00 meeting is at 10:00 on 238 of 365 days of 2026, from the first morning after the March clock change.

## How it works

![Diagram](diagram.svg)

Layout works on events as minutes since midnight with exclusive ends. Events that overlap directly or through a chain form a cluster, and every event in a cluster shares one column width so the cluster lines up. `layoutGreedy` sorts by start (longest first on ties) and puts each event in the first column whose last event has ended, opening a new column only when none has. For intervals this is optimal: the cluster gets exactly as many columns as its maximum overlap, 33 here, and the mean event width rises from 0.5% to 3.0%. `maxOverlap` sweeps start and end edges to check that; `layoutNaive` is the one-column-per-event baseline.

Time works on instants as UTC milliseconds and never reads the wall clock. `civilFromDays` and `daysFromCivil` convert between day numbers and calendar dates, and a `Zone` is a standard offset, a summer offset and the UTC instants summer time starts and ends: `NEW_YORK` and `LONDON` encode the current US and UK rules, and the tests check them against `Intl.DateTimeFormat` for every hour of 2026. `toLocal` turns an instant into wall time; `fromLocal` turns wall time into an instant, moving times skipped by a spring change forward by the gap (2:30 becomes 3:30) and taking the earlier instant for times that happen twice in autumn, as RFC 5545 specifies. `dailyAsUtc` stores the meeting as an instant plus multiples of 24 hours; `dailyInZone` stores "9:00 in America/New_York" and expands each day's occurrence in that zone, which is 9:00 on all 365 days. Stored correctly, the meeting still moves for London attendees on 28 days, because the US and UK change their clocks on different weekends.

## The code

- [`Ev`, `layoutGreedy`, `layoutNaive`, `maxOverlap`, `randomDay`](calendar-layout-and-time.ts)
- [`civilFromDays`, `daysFromCivil`, `weekday`](calendar-layout-and-time.ts)
- [`Zone`, `NEW_YORK`, `LONDON`, `offset`, `toLocal`, `fromLocal`](calendar-layout-and-time.ts)
- [`dailyAsUtc`, `dailyInZone`](calendar-layout-and-time.ts)

## Run it

```bash
npx tsx chapters/part-15/62-calendar-layout-and-time/demo.ts
npx vitest run 62-calendar-layout-and-time
```

<!-- demo-output:start -->
```text
MODEL: a day view with 200 events from 08:00 to 18:00; a daily 09:00 New York meeting from 2026-01-05 for 365 days
[1/2] Columns in the day view (most events overlapping at one moment: 33)
layout                                          columns in the widest cluster  mean event width
----------------------------------------------  -----------------------------  ----------------
one column per event in an overlapping cluster  200                            0.5%            
greedy: first free column                       33                             3.0%            
[2/2] The daily 09:00 meeting across two DST changes
stored as                                    occurrences not at 09:00 in New York
-------------------------------------------  ------------------------------------
one UTC instant + 24 h each day              238 of 365                          
09:00 in America/New_York, expanded per day  0 of 365                            
  First drift with UTC storage: 2026-03-08 10:00 New York, after the March change.
  Stored with its zone, the meeting still moves for London attendees on 28 days, when only one country is on summer time.

RESULT: 200 events: greedy packing uses 33 columns, exactly the maximum overlap of 33; one column per event uses 200.
        daily 09:00 in New York: stored in UTC it drifts an hour on 238 of 365 days, stored with its zone on 0.
```
<!-- demo-output:end -->

## Trade-offs

Store a recurring event as a rule in local time with an IANA zone name (RFC 5545's `DTSTART;TZID=` plus `RRULE`), and expand it when reading; store single events as UTC instants plus the zone they were created in, so they can be shown correctly and edited in their own terms. Expanding rules on read costs work for every view and needs an upper bound for rules without an end; materializing occurrences on write is cheaper to query but must be redone when the rule or the zone rules change. Time zone rules do change: countries move their clocks with a few weeks' notice, so take them from the platform's IANA database (`Intl`, and `Temporal` where available) rather than hand-written rules like this chapter's. Temporal reached Stage 4 at TC39 in 2026 and is due in ES2027; Firefox 139 and Chrome 144 ship it, and stable Safari does not yet. Until it does, write calendar code against the Temporal API and load a polyfill (`@js-temporal/polyfill` or `temporal-polyfill`) only when `globalThis.Temporal` is missing, so the polyfill disappears from most sessions as browsers catch up. All-day events are dates, not instants: a holiday on 10 March is on 10 March in every zone (the second challenge). Greedy column packing is optimal for column count but can still leave gaps; production calendars also let an event expand into free columns to its right, which makes widths uneven but uses the space.

**Model limits:** two hand-written zones with current rules only, no historical rule changes, no leap seconds, and years before 100 are not handled because `Date.UTC` maps 0-99 to 1900-1999. The layout gives every event in a cluster the same width and ignores minimum heights for short events. Only daily recurrence is in the chapter; the RRULE subset is the first challenge.

## How it's done in production

- [RFC 5545: iCalendar](https://www.rfc-editor.org/rfc/rfc5545): `DTSTART`, `RRULE`, `EXDATE`, `RECURRENCE-ID`, all-day `DATE` values and the rules for skipped and repeated local times
- [IANA time zone database](https://www.iana.org/time-zones): the zone rules every platform ships, and how often they change
- [MDN: Intl.DateTimeFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat): formatting an instant in any IANA zone
- [Temporal documentation](https://tc39.es/proposal-temporal/docs/) and [MDN: Temporal](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal): `ZonedDateTime`, `PlainDate` and disambiguation of wall times
- [TC39 finished proposals](https://github.com/tc39/proposals/blob/main/finished-proposals.md): Temporal at Stage 4, with its expected publication year
- [@js-temporal/polyfill](https://github.com/js-temporal/temporal-polyfill) and [temporal-polyfill](https://github.com/fullcalendar/temporal-polyfill): polyfills for browsers that do not ship Temporal yet
- [RFC 9557](https://datatracker.ietf.org/doc/html/rfc9557): timestamps that carry their zone name, such as `2026-03-02T10:00-05:00[America/New_York]`
- Howard Hinnant, [chrono-compatible low-level date algorithms](https://howardhinnant.github.io/date_algorithms.html): the civil date conversion used here
- [Google Calendar API: events and calendars](https://developers.google.com/calendar/api/concepts/events-calendars) and [Microsoft Graph: patternedRecurrence](https://learn.microsoft.com/en-us/graph/api/resources/patternedrecurrence): how two large calendar APIs store recurrence and zones

## Interview angle

1. How do you lay out overlapping events in a day view? *Hint:* Group overlapping events into clusters and give each event the first column that is free when it starts; that uses exactly the maximum overlap, 33 columns here instead of 200. *Follow-up:* How would you let events expand into empty columns?
2. Why not store a daily meeting as a UTC time plus 24 hours? *Hint:* People mean local wall time; across a DST change it drifts an hour, on 238 of 365 days in the demo. *Follow-up:* What exactly would you store instead?
3. What happens to a 2:30 meeting on the night clocks spring forward? *Hint:* 2:30 does not exist; RFC 5545 moves it forward by the gap, to 3:30. *Follow-up:* And a 1:30 meeting on the night clocks fall back?
4. Why can a correctly stored meeting still move for some attendees? *Hint:* It is fixed in its organizer's zone; attendees in zones that change clocks on other dates see it move, on 28 days a year for London viewing New York. *Follow-up:* How do you warn them?
5. How should an all-day event be stored? *Hint:* As a date, not an instant: a holiday is on its date in every zone, while midnight UTC is the previous evening in New York. *Follow-up:* What about a hotel stay that crosses zones?
6. How do you change one occurrence of a recurring meeting? *Hint:* Keep the rule and add an exception: `EXDATE` removes an occurrence, a `RECURRENCE-ID` override moves or edits it. *Follow-up:* What happens to the exceptions when the rule's time changes?
7. Expand recurrences on read or on write? *Hint:* On read keeps the rule as the source of truth but needs a bounded window; on write is fast to query but must be redone when rules or zone data change. *Follow-up:* How would you index "what is on next Tuesday" for a million users?
8. Where should time zone rules come from? *Hint:* The IANA database through `Intl` or `Temporal`, kept up to date with the platform; never hand-written offsets in production. *Follow-up:* What breaks when a country abolishes DST with two weeks' notice?

## Red flags

- Recurring events stored as UTC plus fixed 24-hour steps
- Fixed UTC offsets such as `-05:00` saved instead of zone names
- All-day events stored as midnight UTC
- One column per overlapping event in a day view
- Time zone rules hard-coded in application code
- Editing one occurrence by rewriting the whole series

## Challenges

1. **`expandRule`**: expand an RRULE subset in local time: `DAILY` and `WEEKLY` with `interval`, `byDay` (0 is Sunday, weeks start on Monday), `count` or `until`, then remove `exdates` and move instances listed in `moved`. As in RFC 5545, `count` limits generated instances before exceptions remove any.
2. **`daysOccupied`**: list the local dates an event appears on for a viewer's zone: all-day events stay on their dates everywhere, timed events land on the viewer's local dates with an exclusive end, so an event ending at midnight does not spill into the next day.

```bash
npx vitest run --config vitest.challenges.config.ts 62-calendar-layout-and-time
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-15/62-calendar-layout-and-time).

## Go further

- [Chapter 11](../../part-03/11-virtualized-list/) (virtualized list): rendering long agenda views
- [Chapter 34](../../part-09/34-icu-messages/) (ICU messages): formatting dates and times for each locale
- [Chapter 61](../61-timeseries-downsampling-and-charts/) (time-series downsampling): another view where time is the main axis
- [RFC 5545, section 3.3.10](https://www.rfc-editor.org/rfc/rfc5545): the full recurrence rule grammar
