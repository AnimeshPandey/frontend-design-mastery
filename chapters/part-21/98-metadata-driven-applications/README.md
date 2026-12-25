# 98 · Metadata-Driven Applications

> Level: L5 · Part 21 · Builds on: 45, 49, 90

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/98-metadata-driven-applications/).
<!-- casebook:end -->

## The problem

A CRM lets each customer's admins shape the product without a release. They add custom fields to a Deal, choose which fields each team sees, and write rules such as "show Discount reason when Discount is over 20%" or "Total is Quantity times Price". The client no longer knows its screens at build time: it renders whatever metadata the server sends. Two things break.

First, metadata moves faster than clients. An admin adds a field with a widget type that shipped this week, while a mobile app is two months behind and a web tab has been open since Monday. Over 180 days and 2,000 record screens, a client that fails on unknown metadata broke 389 screens. A client that silently skips the field and then saves the whole record wiped 1367 values it never showed. Second, rules run on every keystroke. On a 1,000-field form, re-evaluating all 1207 rules took 24.1 ms per keystroke, more than a 16 ms frame.

## How it works

![Diagram: field types, then layouts, then rule graph](diagram.svg)

**Negotiate capabilities, fall back, never overwrite.** `fields` adds 120 custom fields over 180 days, each with a widget type the server had shipped by that day. `clients` opens 2,000 screens from web tabs (mostly current, some up to 10 days old) and mobile apps (up to 60 days behind). `open` applies four policies:

- **Failing the screen** is honest, but it blocks the user.
- **Skipping unknown fields** hid 2610 of them. When the client then saves the whole record, it sends those fields back empty: 1367 values were wiped.
- **Saving only the changed fields** (a PATCH) stops the data loss but still hides the fields.
- **Negotiating capabilities** broke nothing, wiped nothing, and showed the 2610 fields read-only in a widget the client knows. The client sends the widget types it can render, and each widget type in the metadata names a fallback: a rating falls back to a number, a signature to text.

This is the version-skew problem of chapter 49, except that admins, not engineers, ship the new version.

**Compile rules into a dependency graph.** `form` generates computed fields, visibility rules and required rules, each reading a few fields before it. `typing` replays 1,000 keystrokes three ways:

- **Re-evaluating every rule** is always correct, but grows with the form: 1.24 ms at 50 fields, 24.14 ms at 1,000.
- **Re-evaluating only rules that read the edited field** is cheap (2.4 rules) and wrong. When the edited field feeds a computed value, rules that read the computed value are not re-run, and 280 of 1,000 keystrokes left a value stale.
- **Following the dependency graph** re-runs the readers, and the readers of anything they changed, in topological order. It evaluated 4.7 rules (0.09 ms) and was never stale.

The graph is built once, when an admin publishes. That is also the moment to refuse a cycle, rather than discovering it in a user's browser.

**Fewer layouts, more rules.** `layoutCost` adds 60 fields over a year to an organisation with 8 record types and 12 profiles (each defines what the users assigned to it may do):

- **A layout per record type and profile** is 96 layouts and 2385 admin edits, because a field visible to five profiles on four record types must be placed 20 times.
- **A layout per record type with visibility rules** is 8 layouts and 344 edits, at 27.0 rule evaluations per render.
- **One layout for everything** is 117 edits and 57.0 rules per render.

Both rule-heavy options rely on the dependency graph, which evaluates only the rules a change can affect.

## The code

- [`WIDGETS`, `release`, `fields`, `clients`, `POLICIES`, `open`](metadata-driven-applications.ts): field types arriving ahead of clients, under four policies
- [`form`, `keystrokes`, `UPDATES`, `typing`, `RULE_MS`](metadata-driven-applications.ts): rules re-evaluated three ways on each keystroke
- [`additions`, `LAYOUTS`, `layoutCost`](metadata-driven-applications.ts): layouts to maintain against rules per render

## Run it

```bash
npx tsx chapters/part-21/98-metadata-driven-applications/demo.ts
npx vitest run 98-metadata-driven-applications
```

<!-- demo-output:start -->
```text
MODEL: admins add custom fields, rules and layouts at runtime; the client renders whatever metadata the server sends
[1/3] Metadata ahead of clients: 120 custom fields added over 180 days, a client release every 14 days, 2,000 record screens opened and saved
policy for a field type the client does not know  screens that fail  fields not shown  values wiped on save  fields shown read-only in a fallback
------------------------------------------------  -----------------  ----------------  --------------------  ------------------------------------
fail the screen                                   389                0                 0                     0
skip unknown fields, save the whole record        0                  2610              1367                  0
skip unknown fields, save changed fields          0                  2610              0                     0
negotiate capabilities, fall back                 0                  0                 0                     2610
[2/3] Rules on every keystroke: computed fields, visibility and required rules, 1,000 keystrokes per form
fields  rules  on each keystroke                             rules evaluated  time per keystroke  keystrokes that left a value stale
------  -----  --------------------------------------------  ---------------  ------------------  ----------------------------------
50      62     re-evaluate every rule                        62.0             1.24 ms             0
50      62     re-evaluate rules that read the edited field  2.3              0.05 ms             187
50      62     follow the dependency graph                   3.1              0.06 ms             0
200     230    re-evaluate every rule                        230.0            4.60 ms             0
200     230    re-evaluate rules that read the edited field  2.2              0.04 ms             316
200     230    follow the dependency graph                   3.5              0.07 ms             0
1000    1207   re-evaluate every rule                        1207.0           24.14 ms            0
1000    1207   re-evaluate rules that read the edited field  2.4              0.05 ms             280
1000    1207   follow the dependency graph                   4.7              0.09 ms             0
[3/3] Layouts for 8 record types and 12 profiles, as admins add 60 fields over a year
approach                                    layouts to maintain  admin edits to add 60 fields  visibility rules evaluated per render
------------------------------------------  -------------------  ----------------------------  -------------------------------------
a layout per record type and profile        96                   2385                          0.0
a layout per record type, visibility rules  8                    344                           27.0
one layout, visibility rules                1                    117                           57.0

RESULT: failing on an unknown field type broke 389 of 2000 screens (578 of the 2000 ran on mobile, up to 60 days behind); skipping it and saving the whole record wiped 1367 values
        negotiating capabilities broke nothing, wiped nothing and showed 2610 fields read-only in a widget the client knows
        on a 1000-field form re-evaluating all 1207 rules costs 24.1 ms a keystroke; the dependency graph evaluates 4.7 (0.09 ms); re-evaluating only direct readers left a value stale after 280 of 1000 keystrokes
        a layout per record type and profile means 96 layouts and 2385 edits for 60 fields; a layout per record type with visibility rules, 8 layouts and 344 edits, at 27.0 rules per render
```
<!-- demo-output:end -->
## Trade-offs

Metadata-driven screens let customers change the product without a release, but every customer's metadata becomes a small program with no type checker. The platform has to provide one: validate metadata when it is published, compile its rules, and test layouts against the oldest client still supported. Fallbacks cost some honesty: a rating shown read-only as a number is better than nothing, but the user should see a hint to update the app. Capability negotiation means the server must downgrade metadata for each client until the oldest supported client is retired. A rule language limited to expressions (no loops, no network calls) is far easier to analyse than arbitrary script. Generative UI (chapter 90) has the same constraint: the model produces metadata, and the client renders only components it knows.

**Model limits:** one fallback per widget type, every session saving once, a field either filled on every record or on none, rules with a fixed cost of 0.02 ms each, reads limited to the 40 fields before a rule, a dependency graph that re-runs every reachable rule even when a computed value did not change, and admin edits counted without the time it takes to find the right layout.

## How it's done in production

- [Notion: the data model behind Notion's flexibility](https://www.notion.com/blog/data-model-behind-notion): blocks with a type, properties and content, rendered by type
- [JSON Schema](https://json-schema.org/understanding-json-schema/about): describing record shapes as data
- [JSON Forms: rules](https://jsonforms.io/docs/uischema/rules/): showing, hiding, enabling and disabling controls from conditions in a UI schema
- [react-jsonschema-form](https://rjsf-team.github.io/react-jsonschema-form/docs/): forms rendered from a schema and a UI schema, with custom widgets
- [Microsoft Dataverse: business rules](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/data-platform-create-business-rule): no-code rules for visibility, requirement and default values

## Interview angle

1. An admin adds a field with a new widget type. What happens to a mobile app two months behind? *Hint:* Fail, skip or fall back; failing broke 389 of 2000 screens in the model. *Follow-up:* How does the server know what the client can render?
2. Why is skipping unknown fields dangerous? *Hint:* A whole-record save sends them back empty, and 1367 values were wiped. *Follow-up:* Which save shape avoids it?
3. How would you evaluate form rules on each keystroke? *Hint:* A dependency graph compiled at publish time: 4.7 rules instead of 1207 on a 1,000-field form. *Follow-up:* What is early cutoff, and when does it help?
4. Why not re-run only the rules that read the edited field? *Hint:* Computed values feed other rules; 280 of 1,000 keystrokes left a value stale. *Follow-up:* How would you test for stale values?
5. Where should a rule cycle be caught? *Hint:* When the admin publishes, with the cycle named, never in a user's browser. *Follow-up:* What if two admins' separate changes form the cycle together?
6. A page layout per profile, or one layout with visibility rules? *Hint:* 96 layouts and 2385 edits, against 8 layouts, 344 edits and 27 rule evaluations per render. *Follow-up:* How do you show an admin why a field is hidden for one user?
7. How do you keep metadata-driven screens fast? *Hint:* Cache metadata by version, compile layouts and rules once per version, render only what is visible. *Follow-up:* What happens to open tabs when an admin publishes?
8. How does this relate to generative UI? *Hint:* Both render data that describes UI, so the client keeps a registry of known components with fallbacks. *Follow-up:* What validation runs before model output is rendered?

## Red flags

- A client that throws on an unknown field type
- Hiding fields the client cannot render, then saving the whole record
- Re-evaluating every rule on every keystroke
- Re-running only the direct readers of the edited field
- Rule cycles discovered at runtime
- A page layout for every profile on every record type

## Challenges

1. **`compileRules`**: given rules as `{ id, target, reads }`, return the evaluation order (each rule after the rules whose targets it reads, the earliest ready rule first) and, for every field a rule reads, the rules a change to it reaches, directly or through computed values, in evaluation order. If the rules form a cycle, return the cycle as a closed list of fields instead.
2. **`resolveLayout`**: given layouts that may name a record type, a profile, both or neither, pick the most specific match (the first on a tie). Render each field with its widget if the client supports it, otherwise read-only with the first fallback it supports, and list the fields it cannot show.

```bash
npx vitest run --config vitest.challenges.config.ts 98-metadata-driven-applications
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-21/98-metadata-driven-applications).

## Go further

- [Chapter 45](../../part-13/45-forms-and-validation/) (forms and validation): the form state the rules feed
- [Chapter 49](../../part-14/49-deployment-skew-and-versioning/) (deployment skew and versioning): old clients against new servers
- [Chapter 90](../../part-20/90-generative-ui/) (generative UI): a model producing the metadata instead of an admin
- [Chapter 96](../96-authorization-in-the-ui/) (authorization in the UI): what a user may see and do at all, before layouts decide where
