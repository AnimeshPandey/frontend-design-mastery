# Interview 07 · Design a multi-step checkout

> 45-minute frontend system design mock. Chapters: 08, 10, 15, 21, 23, 25.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Steps, guest checkout, payment provider, device class |
| Estimate | 5 | Step transitions, request count, payment idempotency |
| API and client model | 5 | Cart, address, session, confirm |
| Component tree | 10 | Stepper, forms, review, pay button, focus per step |
| Deep dives | 15 | Pessimistic pay, in-step undo, session security, error announcements, timeout races |
| Wrap | 5 | Cart persistence, failure recovery, metrics |

## Clarifying questions

1. How many steps? → Three: shipping address, delivery and payment, then review.
2. Is guest checkout allowed? → Yes, with an optional account created afterwards.
3. How are cards captured? → By the payment provider's hosted fields in an iframe; card numbers never reach our DOM.
4. Which devices? → Mobile web first, so touch targets and the on-screen keyboard matter.
5. Single-page or multi-page steps? → A single-page flow with real URLs per step so Back works.
6. What happens on refresh? → The cart and entered address survive; card fields do not.
7. What must never happen? → A double charge, or a charge with no confirmation shown.
8. How are errors shown? → Inline per field, plus a summary that is announced to screen readers.
9. Which regions? → Several countries, so address fields and validation vary.

## Client-cost estimate

- **Steps:** 3 steps are about 3 route transitions, with the cart and totals recomputed on every change.
- **Network:** about 6 to 8 requests in total: cart, address validation, shipping options, session creation and confirmation.
- **Payment:** one confirm call per attempt, always with an idempotency key so a retry cannot charge twice.
- **DOM:** forms of under 50 fields, so there is no virtualization problem; the risk is correctness and accessibility.

## API and client model

- `GET /cart` returns line items, totals and shipping options for the session.
- `POST /checkout/session` creates a payment session and returns the provider token plus an idempotency key.
- `POST /checkout/confirm` finalises the order with `{ sessionId, idempotencyKey }` and is safe to retry.
- Client state: a form draft persisted per step, the cart entity, a single `payStatus` of idle, pending, succeeded or failed, and a dirty flag for the navigation blocker.

## Component tree

```text
CheckoutRoute (/checkout/shipping | /delivery | /review)
  Stepper (aria-current on the active step)
  StepForm (inline errors, error summary region)
  PaymentFrame (provider iframe)
  ReviewSummary
  PayButton (disabled while pending, never debounced)
FocusManager (moves focus to the step heading on change)
```

## Deep dives

- [10 optimistic UI](../chapters/part-02/10-optimistic-ui/): an optimistic flow paints at 0 ms and a pessimistic one at 200 ms, and payment is the case where you wait: show a pending state and confirm only when the server does.
- [15 undo and redo](../chapters/part-03/15-undo-redo/): coalesced typing gives an undo depth of 1 and 100 edits undo and redo to the same state, so address edits within a step can be undone without a server call.
- [25 client routing](../chapters/part-06/25-client-routing/): 50 scroll restores and 1 blocked navigation show a dirty-form blocker, so leaving a half-filled step asks before discarding it.
- [21 accessible patterns](../chapters/part-04/21-accessible-patterns/): a polite live region recorded 2 announcements in the scripted flow, so validation summaries are announced and focus moves to the first error.
- [08 abort, races and stale results](../chapters/part-02/08-abort-races-and-stale/): 1 request is aborted and 0 remain in flight, so a timed-out confirm cannot later overwrite a newer retry.
- [23 tokens and storage](../chapters/part-05/23-tokens-and-storage/): an XSS payload reads the localStorage token but cannot read an HttpOnly cookie, so the session lives in a Secure, HttpOnly, SameSite cookie with a CSRF token on the confirm call.

## Accessibility and security

Move focus to the new step's heading and announce the step change, tie each error to its field with `aria-describedby`, and never rely on colour alone. Keep card data inside the provider's iframe so it never touches our DOM or logs, send CSRF tokens on state-changing calls, and make confirm idempotent on the server as well: client-side protection alone is not enough.

## Wrap

Persist the draft but never card fields, keep the pay button disabled while a request is pending, and offer a clear recovery path when confirm times out: look up the order by idempotency key before asking the user to retry. Track step drop-off, validation error rate, payment failure rate and time to confirm.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Validates on blur and submit, keeps step state in the URL and form draft, and never double-submits payment.
- **Senior:** Uses an idempotency key for the order request and handles slow or failed payment without losing the cart.
- **Senior:** Makes every step accessible: labels, error summaries, focus on the first error.
- **Staff:** Keeps payment fields in the provider's isolated frame so the app stays out of card-data scope.
- **Staff:** Defines step contracts so tax, shipping and payment teams can change a step independently.
- **Staff:** Instruments drop-off per step and error rate per payment method, with alerts on spikes.
- **Principal:** Weighs a hosted checkout against an embedded one by conversion, compliance scope and control.
- **Principal:** Decides which steps are worth A/B testing given the revenue at risk.
- **Principal:** Sets the policy for third-party scripts on checkout pages, because each one is a security risk.

## Red flags

- A debounced Pay button
- Session or payment tokens in localStorage
- Losing the cart or address on refresh
- Retrying a payment without an idempotency key
- Errors that are shown visually but never announced

## Follow-ups

1. What do you show when confirm times out and you do not know whether it succeeded?
2. How do you handle a price change between review and pay?
3. How would you support 3-D Secure redirects without losing state?
4. What changes for guest versus signed-in checkout?
5. How would you validate addresses without blocking typing?
6. How do you test the double-click case?
