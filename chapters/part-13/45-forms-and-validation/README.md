# 45 · Forms and Validation

> Level: L4 · Part 13 · Builds on: 01, 08, 21

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/45-forms-and-validation/). Bug cases on this topic: [aria-live for Form Errors](https://frontendcasebook.com/aria-live-polite-errors/), [autocomplete for Password Managers](https://frontendcasebook.com/autocomplete-attributes/), [Von Restorff: Make Errors Visible](https://frontendcasebook.com/von-restorff-error-state/), [Controlled vs Uncontrolled Forms](https://frontendcasebook.com/controlled-uncontrolled-inputs/).
<!-- casebook:end -->

## The problem

Large forms fail in two ways that small ones hide. The first is render cost: keep a 200-field form in one state object and every keystroke re-renders all 200 fields, because each field reads from the object that just changed. The second is async validation: a "username available?" check sent on each keystroke can resolve out of order, and if the last response to arrive wins, the field shows a result for a value the user has already changed. In the demo, typing "username" with responses taking 10 to 400 ms shows a stale result in 5,280 of 10,000 seeded runs. Per-field subscriptions cut renders to 1 per keystroke, and accepting only the response for the current input shows 0 stale results.

## How it works

![Diagram: form-level state, then field subscriptions, then async validation](diagram.svg)

`createFormStore(names, mode)` holds one value per field and counts renders. In `form-level` mode every field listens to the whole form, as a component that reads `values[name]` from one `useState` object does, so `setValue` renders all fields. In `field-subscriptions` mode each field subscribes to its own name, so `setValue` renders one. That is the model behind subscription-based form libraries; uncontrolled inputs go further, since typing into them re-renders nothing.

`typeAndValidate(rng, text, guard, debounceMs)` types a word one letter every 50 ms and sends a check per keystroke, or only for keystrokes followed by a pause of at least `debounceMs` (chapter 01). Each response arrives after a seeded latency of 10 to 400 ms, and the events are replayed in time order. With `guard: "none"` the last response to arrive sets the shown result; with `guard: "latest"` a response is accepted only if it belongs to the keystroke the field is currently showing, the same idea as the request ids of chapter 08. A run is stale when, after the last response, the result shown describes a value other than the field's current one. `interleavings(rng, runs, guard, debounceMs)` repeats that over seeded runs: last-wins is stale in 5,280 of 10,000, the guard in 0, and the guard with a 200 ms debounce stays at 0 while sending 1 request per word instead of 8.

## The code

- [`createFormStore`](forms-and-validation.ts)
- [`typeAndValidate`, `interleavings`](forms-and-validation.ts)

## Run it

```bash
npx tsx chapters/part-13/45-forms-and-validation/demo.ts
npx vitest run 45-forms-and-validation
```

<!-- demo-output:start -->
```text
MODEL: a 200-field form, and an async "username available?" check while "username" is typed, one letter every 50 ms
[1/3] Field renders per keystroke
state shape                  renders
---------------------------  -------
one form-level state object  200
per-field subscriptions      1
[2/3] Async validation over 10,000 seeded interleavings (latency 10-400 ms)
strategy                           stale results shown  requests per word
---------------------------------  -------------------  -----------------
last response wins                 5280                 8
only the current input's response  0                    8
guard + 200 ms debounce            0                    1
[3/3] What the numbers mean
  Render cost follows who subscribes; validation correctness follows which response you accept.

RESULT: 200-field form: 200 renders per keystroke with form-level state, 1 with field subscriptions.
        async validation: last-wins shows a stale result in 5280 of 10000 runs; guarded 0.
```
<!-- demo-output:end -->

## Trade-offs

Per-field subscriptions make keystrokes cheap but scatter state: a submit button that needs "is the form valid" or a summary that shows every value now needs its own subscription, and fields that depend on each other must subscribe to each other. One form-level object is simpler to read, debug and serialise, and is fine for small forms. Uncontrolled inputs read from the DOM cost no renders at all but make live formatting and dependent fields harder. Validating on every keystroke gives fast feedback but is noisy for screen reader users and costs server calls; validating on blur or submit is quieter and later. Debouncing cuts requests but delays the answer, and it never fixes ordering on its own: a slow response can still arrive after a fast one, which is why the guard is still needed.

**Model limits:** a render is counted as one unit regardless of the field's size, typing speed is fixed at 50 ms per letter, and availability is a fake rule (even length). There is no abort, so ignored responses still cost the server. The proportions are what matter: renders follow subscriptions, and staleness follows which response you accept: with the guard it stays at 0 whatever the latencies.

## How it's done in production

- React Hook Form, [Advanced usage](https://react-hook-form.com/advanced-usage): uncontrolled inputs and isolated re-renders in large forms
- TanStack Form, [Validation](https://tanstack.com/form/latest/docs/framework/react/guides/validation): sync and async validators, debounce and when validation runs
- MDN, [Constraint validation](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Constraint_validation): built-in browser validation before any JavaScript
- W3C WAI, [Form notifications](https://www.w3.org/WAI/tutorials/forms/notifications/) and WCAG [Error identification](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html): announcing errors so everyone can find and fix them (chapter 21)
- web.dev, [Help users enter the right data in forms](https://web.dev/learn/forms/validation): when to validate and how to show it

## Interview angle

1. A 200-field form lags on every keystroke. Why, and what do you change? *Hint:* With one form-level state object every field re-renders on each change, 200 renders per keystroke; subscribe each field to its own value to get 1, or use uncontrolled inputs so typing renders nothing. *Follow-up:* How does the submit button learn whether the form is valid without re-rendering on each keystroke?
2. An async username check sometimes says "taken" for a name the user has already changed. What is wrong? *Hint:* Responses resolve out of order and the last to arrive wins; accept a response only if it belongs to the current input, which takes stale results from 5,280 of 10,000 runs to 0. *Follow-up:* Would aborting the older requests be enough on its own?
3. Does debouncing fix stale validation results? *Hint:* No: it reduces requests, 8 to 1 per word in the demo, but a slow response can still land after the user types again, so the guard is still required. *Follow-up:* How do you choose the debounce delay (chapter 01)?
4. When should a field be validated: on change, on blur or on submit? *Hint:* Validate on blur or submit first, then on change once the field has shown an error so the user sees it clear; async checks on a pause. *Follow-up:* How does that choice affect screen reader users?
5. How do you validate rules that span fields, like password confirmation or a date range? *Hint:* Run cross-field rules on the form values, attach each error to one target field, and revalidate that target when any field in the rule changes. *Follow-up:* Where should a rule that spans three fields put its error?
6. How do you make validation errors accessible? *Hint:* Tie each message to its input with `aria-describedby`, set `aria-invalid`, move focus to the first invalid field on submit and announce a summary (chapter 21). *Follow-up:* Why not announce every keystroke's error with a live region?
7. How do you autosave a form without overwriting someone else's edits? *Hint:* Debounce saves and send the version the edits were based on; the server rejects a stale version and the client shows a conflict instead of overwriting. *Follow-up:* What choices should the conflict UI offer?
8. Where does form state belong in a state taxonomy? *Hint:* It is a draft owned by the form until submit, initialised from server data but not written back into the server cache until the save succeeds (chapter 42). *Follow-up:* What happens to the draft if the server data refetches while the user edits?

## Red flags

- One state object for a large form, re-rendering every field on each keystroke
- Showing whichever async validation response arrives last
- Treating debounce as the fix for out-of-order responses
- Errors shown only by colour, or not linked to their input
- Cross-field errors attached to no field, or never revalidated when the other field changes
- Autosave that overwrites the server copy without checking its version

## Challenges

1. **`validateCrossField`**: apply cross-field rules and return each failing rule's message keyed by its target field; with **`fieldsToRevalidate`**, return the targets of every rule that involves a changed field.
2. **`createAutosave`**: debounce edits for `delay` ms on a `Clock`, save with the base version, enter a `conflict` status when the server has moved on, and `resolve("mine")` by saving the local values on top of the server's version.

```bash
npx vitest run --config vitest.challenges.config.ts 45-forms-and-validation
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-13/45-forms-and-validation).

## Go further

- [Chapter 01](../../part-01/01-debounce-throttle/) (debounce and throttle): choosing when async checks fire
- [Chapter 08](../../part-02/08-abort-races-and-stale/) (abort, races and stale responses): the request-id guard used here
- [Chapter 21](../../part-04/21-accessible-patterns/) (accessible patterns): live regions that announce errors to assistive technology
- [Chapter 42](../42-state-taxonomy-and-ownership/) (state taxonomy and ownership): form drafts as their own kind of state
- Zod, [API reference](https://zod.dev/api): schema validation with refinements for cross-field rules
