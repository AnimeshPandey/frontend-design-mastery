# 130 · Clickjacking and UI Redressing

> Level: L6 · Part 25 · Builds on: 36, 128, 21

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/130-clickjacking-and-ui-redressing/). Bug cases on this topic: [autocomplete for Password Managers](https://frontendcasebook.com/autocomplete-attributes/), [sr-only Without Hiding Focus](https://frontendcasebook.com/screen-reader-only-class/), [frame-ancestors and Clickjacking](https://frontendcasebook.com/clickjacking-frame-ancestors/).
<!-- casebook:end -->

## The problem

An identity provider's OAuth consent page asks "Allow Acme Notes to read your files?" with an Authorize button. An attacker's page shows a "double-click to prove you are human" prompt in a new window and, behind it, points the original tab at the consent page for the attacker's own app. The first click closes the prompt on `mousedown`; the second lands on Authorize. The page sent `frame-ancestors 'none'` and its cookies are `SameSite=Lax`, and neither mattered, because nothing was framed and the consent page was a normal top-level window.

Clickjacking (UI redressing) is any attack that gets a real click on a control the person did not mean to click: a transparent frame over a game, a button hidden under a host page's content, a window swapped mid double-click, or a password manager's autofill menu made invisible by the page it was injected into. The browser sees a trusted click from a real person, so the defense has to come from the page: who may frame it, whether it is visible when clicked, and whether the person did anything on it before clicking.

## How it works

![Diagram: attacker page, then hidden target, then click](diagram.svg)

**Defending the consent page.** `framing` sends 10,000 attempts at a signed-in person: invisible frames over a decoy (half), the same in a sandboxed iframe that blocks the page's scripts (a quarter), and double-click window swaps (a quarter). 60% of attempts get the click.

- **No defense** (the session cookie is `SameSite=None` because single sign-on needs it): 6,042 authorizations hijacked.
- **A frame-busting script** that hides the page when `top !== self`: 2,997. An iframe with `sandbox="allow-forms"` runs no script, so the buster never runs while the form still submits. The classic `top.location = self.location` buster does worse: Chrome, Safari and Firefox stop a cross-origin frame from navigating the top page until the person has interacted with it or allowed the redirect, and OWASP rates that version as not recommended and lists the ways around it.
- **Session cookie `SameSite=Lax`**: 1,522. A framed page gets no session, so there is nothing to authorize; but every flow that relies on cross-site cookies, such as some single sign-on and embeds, has to change.
- **`frame-ancestors 'none'` and `X-Frame-Options: DENY`**: 1,522, the same protection without touching cookies. The CSP directive wins when both are present; `X-Frame-Options` covers old browsers, and current browsers ignore a header with its `ALLOW-FROM` value.
- **Plus a gesture check on sensitive buttons**: 0. The remaining 1,522 are all double-click swaps, which no framing header can see.

**Embedded buttons.** Some actions must be embeddable, such as a subscribe or follow button on other sites. `embed` follows 100,000 clicks a day, 2% from hosts that hide the button under their own content.

- **Accept every click**: 2,022 subscriptions a day hijacked.
- **Confirm every action in a popup**: none hijacked, and 19,472 legitimate subscriptions lost to people who abandon the extra window.
- **IntersectionObserver v2 where supported, accepting clicks elsewhere**: with `trackVisibility: true` (and a `delay` of at least 100 ms), the browser reports `isVisible` only when the element is uncovered, fully opaque and unfiltered. Clicks on a hidden button open a popup instead. 581 hijacked where the API is missing, and 818 legitimate subscriptions lost on hosts that styled the widget with opacity below 1, a filter, or a transform other than a move or an enlargement, which also counts as not visible.
- **IntersectionObserver v2 where supported, a popup elsewhere or when not visible**: none hijacked, 6,657 lost. MDN lists `trackVisibility` as experimental and not Baseline, so the fallback decides the trade.

**The gesture check.** `gesture` takes the 1,522 swaps that survive framing headers and 10,000 legitimate people a day on the consent page, a quarter of them on touch screens, and 4% of the rest using a screen reader or voice control.

- **No gesture check**: 1,522 hijacked.
- **Buttons disabled until a mouse move or Tab**, as proposed by the researcher who described double-clickjacking: no hijacks, and 363 people locked out. A screen reader's virtual cursor or a voice command can click a button without moving the mouse or pressing Tab, and a disabled button cannot be clicked at all.
- **A click with no gesture first asks to click again**: no hijacks, nobody locked out, and an extra click for the same 363 people. The swap's second click is spent on the prompt.
- **Re-authenticate with a passkey for every consent**: no hijacks, and an extra step for all 10,000. OWASP says a mouse move or key press alone does not show that the person approves the action, and recommends transaction authorization for high-risk actions, so keep this for deleting a workspace or moving money, not for every consent.

## The code

- [`attacks`, `FRAMING`, `framing`](clickjacking-and-ui-redressing.ts): framing defenses on a consent page
- [`embedClicks`, `EMBED`, `embed`](clickjacking-and-ui-redressing.ts): checking clicks on an embedded button
- [`people`, `GESTURE`, `gesture`](clickjacking-and-ui-redressing.ts): gesture checks against double-click swaps

## Run it

```bash
npx tsx chapters/part-25/130-clickjacking-and-ui-redressing/demo.ts
npx vitest run 130-clickjacking-and-ui-redressing
```

<!-- demo-output:start -->
```text
MODEL: an OAuth consent page and a delete-workspace button, plus a subscribe button that other sites embed
[1/3] 10,000 attempts to make a signed-in person click Authorize without seeing it
defense on the consent page                                authorizations hijacked  by framed overlays  by sandboxed frames  by double-click swaps
---------------------------------------------------------  -----------------------  ------------------  -------------------  ---------------------
no defense (session cookie SameSite=None for SSO)          6042                     3045                1475                 1522
a frame-busting script                                     2997                     0                   1475                 1522
session cookie SameSite=Lax                                1522                     0                   0                    1522
frame-ancestors 'none' and X-Frame-Options DENY            1522                     0                   0                    1522
frame-ancestors plus a gesture check on sensitive buttons  0                        0                   0                    0
[2/3] 100,000 clicks a day on an embedded subscribe button
how the widget checks a click                                                   subscriptions hijacked  legitimate subscriptions lost  popups shown
------------------------------------------------------------------------------  ----------------------  -----------------------------  ------------
accept every click                                                              2022                    0                              0
confirm every action in a popup                                                 0                       19472                          100000
IntersectionObserver v2 where supported, accept clicks elsewhere                581                     818                            5561
IntersectionObserver v2 where supported, a popup elsewhere or when not visible  0                       6657                           35542
[3/3] 10,000 people a day on the consent page, and the double-click swaps that survive frame-ancestors
gesture check                                      authorizations hijacked  people locked out  people asked for an extra step
-------------------------------------------------  -----------------------  -----------------  ------------------------------
no gesture check                                   1522                     0                  0
buttons disabled until a mouse move or Tab         0                        363                0
a click with no gesture first asks to click again  0                        0                  363
re-authenticate with a passkey for every consent   0                        0                  10000

RESULT: with no defense 6042 of 10,000 attempts got an authorization; a frame-busting script left 2997 because sandboxed frames never run it; SameSite=Lax and frame-ancestors each left 1522, all double-click swaps in a top-level window; adding a gesture check left 0
        accepting every embedded click let 2022 subscriptions a day be hijacked; a popup for every action stopped them and lost 19472; IntersectionObserver v2 with a popup fallback stopped them and lost 6657, while accepting clicks where it is unsupported let 581 through
        disabling buttons until a mouse move or Tab stopped all 1522 swaps and locked out 363 screen reader and voice control users; asking for a second click instead locked out none and added a step for 363; re-authenticating every consent added a step for all 10000
```
<!-- demo-output:end -->

## Trade-offs

Framing headers are free for pages that are never embedded, and a list of allowed partners for pages that are; the cost is knowing which is which. `SameSite=Lax` protects framed pages as a side effect but changes how sign-in and embeds work. Popups for embedded actions stop hijacks and, in the model, lose a fifth of conversions; visibility checks lose far fewer but depend on an experimental API and penalize hosts that style the widget. Gesture checks stop double-click swaps cheaply, but disabling buttons fails people using assistive technology, so prefer asking for a second click. Re-authentication is the strongest evidence of intent and the most friction. Browser extensions add their own surface: a 2025 study found that all 11 password managers tested could be clickjacked through the autofill menus they inject into pages in their default configuration, which a site cannot fix but can make harder by never rendering untrusted HTML on any page of its domain or subdomains, since the password managers tested fill saved logins on subdomains too (chapter 129).

**Model limits:** attack kinds come in fixed shares and land 60% of the time; touch users are never attacked, though the researcher reports a double-tap version on mobile; 2% of embedded clicks come from malicious hosts; 70% of clicks are in browsers with IntersectionObserver v2; 6% of honest hosts apply effects that make the widget count as not visible; 20% of people abandon a popup; people using a screen reader or voice control never move the mouse or press Tab first.

## How it's done in production

- [MDN: Clickjacking](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/Clickjacking), [frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) and [X-Frame-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options): framing controls and which one wins
- [OWASP: Clickjacking Defense Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Clickjacking_Defense_Cheat_Sheet.html): why frame-busting scripts fail, `ALLOW-FROM`, double-clickjacking and transaction authorization
- [Paulos Yibelo: DoubleClickjacking](https://evil.blog/2024/12/doubleclickjacking-what.html): the window swap on `mousedown`, OAuth consent as the target, and disabling buttons until a gesture
- [web.dev: IntersectionObserver v2](https://web.dev/articles/intersectionobserver-v2) and [MDN: trackVisibility](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/trackVisibility): what counts as visible, the 100 ms minimum delay, and support
- [Marek Tóth: DOM-based extension clickjacking](https://marektoth.com/blog/dom-based-extension-clickjacking/): password manager autofill menus made invisible by the page, presented at DEF CON 33 in August 2025

## Interview angle

1. Your consent page sends `frame-ancestors 'none'`. Can it still be clickjacked? *Hint:* Yes, by a double-click window swap in a top-level window; 1,522 of 10,000 attempts still worked. *Follow-up:* What does the page need to know about the click?
2. Why not use a frame-busting script? *Hint:* A sandboxed iframe runs no script but can still submit forms; 2,997 hijacks remained. *Follow-up:* Which `sandbox` tokens does the attacker need?
3. Does a `SameSite=Lax` session cookie prevent clickjacking? *Hint:* For framed pages, yes, because they get no session; not for top-level swaps. *Follow-up:* What else breaks when you make the session cookie Lax?
4. How would you protect a button that must be embeddable? *Hint:* IntersectionObserver v2 visibility with a popup fallback: no hijacks and 6,657 lost subscriptions against 19,472 for popups always. *Follow-up:* Why do honest hosts sometimes fail the visibility check?
5. What is wrong with disabling sensitive buttons until the mouse moves? *Hint:* Screen reader and voice control users can click without moving the mouse; 363 a day were locked out. *Follow-up:* How would you keep the protection without the lockout?
6. When would you require re-authentication instead of a gesture check? *Hint:* For the most consequential actions, since a gesture is weak evidence of intent; it costs a step for every person. *Follow-up:* How would you choose which actions qualify?
7. How can a page clickjack a browser extension? *Hint:* Extensions that inject UI into the page can be made invisible by that page; all 11 password managers in a 2025 study were affected by default. *Follow-up:* What can a site do about it?
8. How would you test clickjacking defenses in CI? *Hint:* Check headers on every route, frame each sensitive page from another origin in a browser test, and simulate a click with no prior gesture. *Follow-up:* Which pages legitimately need to be framed?

## Red flags

- A frame-busting script as the only framing defense
- `X-Frame-Options: ALLOW-FROM` in any header
- Framing headers set in a `<meta>` tag, where they do nothing
- OAuth consent, payment or delete buttons that accept the first click after the page appears
- Sensitive buttons disabled until mouse movement, with no path for keyboard and screen reader users
- An embeddable action button that trusts every click
- Login pages that render user-supplied HTML next to password fields

## Challenges

1. **`frameDecision`**: given response headers `{ xFrameOptions, csp }`, the page's own origin and the origins of its ancestors (parent first), return `"allowed"` or `"blocked"`. With no ancestors, allow. If the CSP has a `frame-ancestors` directive, it decides and `X-Frame-Options` is ignored: `'none'` blocks; otherwise every ancestor must match a source, where a source is `'self'`, a scheme such as `https:`, or `scheme://host[:port]` with an optional `*.` prefix that matches subdomains only (ports must match exactly). Otherwise `DENY` blocks, `SAMEORIGIN` (any case) requires every ancestor to be the page's origin, and anything else, including `ALLOW-FROM`, allows.
2. **`gestureGate`**: given events `{ t, type }` with types `focus`, `pointermove`, `keydown` and `click`, and `{ minGapMs }`, return `{ accepted, prompted }`, the times of clicks accepted and of clicks that showed a "click again" prompt. A `focus` (the page shown or the window activated) clears any gesture and any prompt. A `pointermove` or `keydown` is a gesture. A click after a gesture is accepted. A click with no gesture shows the prompt if none is showing; while one is showing, a click at least `minGapMs` after it is accepted and clears the prompt, and an earlier click is ignored.

```bash
npx vitest run --config vitest.challenges.config.ts 130-clickjacking-and-ui-redressing
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-25/130-clickjacking-and-ui-redressing).

## Go further

- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): framing others safely
- [Chapter 128](../128-xs-leaks-and-side-channels/) (XS-Leaks and side channels): `frame-ancestors` and COOP as leak defenses
- [Chapter 21](../../part-04/21-accessible-patterns/) (accessible patterns): keyboard focus and live regions for screen reader users
- [Chapter 124](../../part-24/124-embeddable-widgets/) (embeddable widgets): building the widget that must be framed
- [Chapter 89](../../part-20/89-tool-calls-and-human-in-the-loop/) (tool calls and human in the loop): approvals that must reflect real intent
