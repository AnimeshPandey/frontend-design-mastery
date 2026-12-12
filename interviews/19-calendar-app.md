# Interview 19 · Design a calendar application

> 45-minute frontend system design mock. Level: L5. Chapters: 11, 33, 46, 62.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Views, recurrence, time zones, sharing, offline, scheduling assistant |
| Estimate | 5 | Events per range, recurrence expansion, sync traffic |
| API and client model | 5 | Range queries, event and series model, invitations, delta sync |
| Component tree | 10 | Shell, range store, views, editor, sync engine |
| Deep dives | 15 | Time model, day-view layout, cache by range, offline edits, long agenda |
| Wrap | 5 | Failure modes, metrics, accessibility |

## Clarifying questions

1. Which views? → Day, week, month and a scrolling agenda; week view is the default.
2. Are there recurring events? → Yes: daily, weekly on chosen weekdays, monthly; with single-occurrence changes and cancellations.
3. Do people work across time zones? → Yes, teams span New York, London and Bangalore; events are created in the organizer's zone.
4. Can people see each other's calendars? → Yes, overlaying up to 10 colleagues' calendars to find a free slot.
5. Must it work offline? → Viewing the next two weeks and creating or editing events must work offline.
6. Are there all-day events? → Holidays, out-of-office days and multi-day conferences.
7. How do invitations work? → Organizers invite; attendees accept or decline, and changes notify everyone.
8. How busy are calendars? → Most have 10 to 40 events a week; shared room calendars can have 200 bookings on a day.
9. Does it import and export? → Yes, iCalendar files and subscription links.

## Client-cost estimate

- **Range:** a week of one calendar is 10 to 40 events, about 20 KB; overlaying 10 colleagues is 400 events.
- **Recurrence:** a daily series expands to 365 occurrences a year; expanding only the visible range keeps work bounded.
- **Layout:** a 200-booking day is laid out in columns per overlapping cluster on every change, which must take well under a frame.
- **Sync:** delta sync since a sync token is usually a few events; push notifications trigger it while the app is open.
- **Offline store:** two weeks of 10 calendars is a few hundred events, well under 1 MB in IndexedDB.

## API and client model

- `GET /v1/calendars/:id/events?from=…&to=…` returns single events and recurring series overlapping the range, with exceptions.
- `GET /v1/sync?token=…` returns changed events and series since a sync token.
- `POST /v1/events` and `PATCH /v1/events/:id?scope=this|following|all` create and edit, with an idempotency key and the series version.
- `POST /v1/events/:id/responses` records accept, decline or tentative.
- Model: a series is a start in local wall time plus an IANA zone name, a recurrence rule, excluded dates and moved occurrences; a single timed event is a UTC instant plus its zone; an all-day event is a date, not an instant. Occurrences are expanded on the client for the visible range.

## Component tree

```text
CalendarShell (view, visible range, viewer's zone)
  RangeStore (cached ranges per calendar, invalidated by sync)
    RecurrenceExpander (rule + exceptions → occurrences in range)
  WeekView / DayView (column layout per cluster, now line)
  MonthView (all-day lane, "+3 more" overflow)
  AgendaView (virtualized, infinite in both directions)
  EventEditor (scope picker for series edits, zone-aware time inputs)
  SyncEngine (sync token, push, outbox)
```

## Deep dives

- [62 calendar layout and time](../chapters/part-15/62-calendar-layout-and-time/): stored as a UTC instant plus 24 hours, a daily 09:00 New York meeting drifts an hour on 238 of 365 days, and stored as 09:00 with its zone it drifts on 0, so series keep local wall time plus an IANA zone and are expanded per day; the same model shows London attendees the meeting moving on the days only one country is on summer time.
- [62 calendar layout and time](../chapters/part-15/62-calendar-layout-and-time/): greedy first-free-column packing gives 200 events 33 columns, exactly their maximum overlap, where one column per event gives 200, so day and week views lay out overlapping events per cluster and room calendars stay readable.
- [46 query cache and invalidation](../chapters/part-13/46-query-cache-and-invalidation/): tag invalidation leaves 0 stale screens with 58 refetches where invalidating everything costs 240, so ranges are cached per calendar and week, and a change to a series invalidates only the ranges it touches.
- [33 offline sync conflicts](../chapters/part-08/33-offline-sync-conflicts/): the outbox applies 9 offline mutations once and surfaces 1 conflict by version, so edits made offline carry the series version and a conflicting change by the organizer is shown to the user instead of silently overwritten.
- [11 virtualized list](../chapters/part-03/11-virtualized-list/): 50000 rows mount 23 nodes virtualized, so the agenda view can scroll years of occurrences while mounting only the visible days.

## Accessibility and security

Grids of time are hard for screen readers: give each event a full text label (title, day, start and end in the viewer's zone, and the organizer's zone when different), make views navigable by keyboard by day and by event, and offer the agenda as an accessible alternative to drag-and-drop. Subscription links and imported files are untrusted input: parse them on the server with limits, and never render event descriptions as raw HTML.

## Wrap

Store series as local wall time with a zone and expand on read, store all-day events as dates, cache by range with precise invalidation, lay out by cluster with optimal columns, and queue offline edits with versions. Watch time to render a week, expansion cost per range, sync latency after a change elsewhere, conflict rate and the share of events created across zones.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Stores recurring events as local wall time with an IANA zone and expands them for the visible range.
- **Senior:** Lays out overlapping events in columns per cluster without one column per event.
- **Senior:** Treats all-day events as dates that stay on the same date in every zone.
- **Staff:** Designs series edits with this, following and all scopes, and how exceptions survive a change to the rule.
- **Staff:** Caches by range with invalidation driven by delta sync, and handles conflicts on offline edits.
- **Staff:** Plans for time zone rule changes by relying on the platform's zone database and re-expanding stored series.
- **Principal:** Decides the interoperability boundary (iCalendar, CalDAV, vendor APIs) and its long-term cost.
- **Principal:** Sets how the scheduling assistant balances privacy (free/busy only) against usefulness across an organization.
- **Principal:** Owns the time model as a contract shared by web, mobile, notifications and the server.

## Red flags

- Recurring events stored as UTC instants plus fixed 24-hour steps
- Fixed UTC offsets saved instead of zone names
- All-day events stored as midnight UTC
- Expanding every series for all time on load
- One column per overlapping event
- Editing one occurrence by rewriting the whole series

## Follow-ups

1. The organizer changes a weekly meeting from 10:00 to 11:00 "for all future events". What happens to last week's moved occurrence?
2. How do you show a meeting to someone whose zone has a DST change on a different weekend?
3. A country abolishes DST with two weeks' notice. What breaks, and how do you fix it?
4. How would you find a free slot for 10 people across three zones?
5. Two people edit the same event offline. What does each see when they reconnect?
6. How do you render a month view with 30 events on one day?
