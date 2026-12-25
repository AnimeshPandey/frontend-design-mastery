# 124 · Embeddable Widgets

> Level: L5 · Part 24 · Builds on: 36, 49, 69, 76

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/124-embeddable-widgets/).
<!-- casebook:end -->

## The problem

A company sells a support chat and an analytics panel that its customers put inside their own products. Each customer pastes one snippet into a page the vendor has never seen. On one site, a global `button { width: 100% }` rule turns the chat's send button into a bar across the window. On another, the widget's own `.header` class restyles the host's navigation. A third site runs an old library that replaces `Array.prototype.find`, and the widget throws on load. Customers on Safari see the widget signed out on every site, though they signed in yesterday. Then the vendor renames one event the hosts listen for, and every integration that used it stops working the same morning.

An embeddable widget is a frontend that runs inside someone else's frontend. Three choices decide whether it survives there. How it is isolated from the host page. How it knows who is signed in when browsers block third-party cookies. How new versions reach hosts that will never read the changelog.

## How it works

![Diagram: host page, then widget iframe, then versioned messages](diagram.svg)

**Isolation.** `embed` places the widget on 1,000 host pages. 40% style elements by tag or with `*`, 20% set inherited fonts or colors the widget does not expect, the widget's own rules would leak onto 15%, 8% patch built-ins or define colliding globals, and on 35% the widget's content grows past a fixed frame height.

- **A script adds the widget's markup to the host page**: it looks wrong on 532 hosts and breaks the host page on 153, with 77 script collisions. Every host script can read what the user types into it, and the widget can read the host page.
- **A script attaches the widget in a shadow root** (chapter 69): host selectors stop at the shadow boundary and the widget's styles stay inside, so it looks wrong on only 185 hosts, where inherited properties such as fonts and colors pass through. It still runs in the host's JavaScript realm: 77 collisions, and a closed shadow root does not stop host scripts that patch `attachShadow` before the widget loads.
- **An iframe with a fixed height** (chapter 36): no shared styles or scripts and, because the frame loads from the widget's own origin, nothing readable across it, but it cuts the widget off on the 335 hosts where content grows.
- **An iframe that reports its height with `postMessage`**: a `ResizeObserver` inside the frame sends its height to a small loader script on the host page, which sets the frame's height. No host in the sample sees it cut off.

The loader script is the part that runs in the host page, so keep it small and boring: create the iframe, pass configuration in, relay size and events out. Messages need a protocol. The sender names the target origin in `postMessage(data, targetOrigin)` and never uses `"*"` for anything private. The receiver checks `event.origin` against an exact list, checks `event.source` is the frame or parent it expects, and checks that the message carries its protocol name and a version it supports before reading anything else.

**Who is signed in.** `signIn` follows 10,000 visitors, 35% on browsers that block or partition third-party cookies by default, 5% of Chrome visitors who block them by choice, 70% already signed in on the widget's own site, each visiting 1 to 6 sites that embed it.

- **A normal cookie from the widget's own site**: 37.8% of visits are stuck signed out, and the frame cannot reach that cookie unless it asks for storage access. Safari blocks these cookies by default, and Firefox gives each top-level site its own cookie jar, so the frame never sees the cookie set on the widget's own site. Chrome still sends them outside Incognito unless the person chooses otherwise: in April 2025 Google said it would keep offering people that choice, and in October 2025 that it would retire most of its Privacy Sandbox APIs, including Related Website Sets and `requestStorageAccessFor`.
- **A partitioned cookie** (`Partitioned; Secure`, known as CHIPS): the browser keys it by the top-level site, including its scheme, so it works in every current engine (Safari since 26.2) but only on the site where it was set. The person signs in again inside each host: 3.48 sign-ins per visitor.
- **Asking for storage access when the person clicks**: `document.requestStorageAccess()` needs a user gesture and may show a browser prompt; once granted, the frame gets its unpartitioned cookies. 1.63 sign-ins and prompts per visitor.
- **The host's server hands the widget a short-lived token**: when the host is your customer and already knows who its user is, its backend asks yours for a token scoped to that user and passes it into the frame. No visit is stuck and nobody is prompted, but every host has server work to do.

Enterprise embeds (analytics in a customer's admin console, a support panel in a customer's app) often take the token route, because the host owns the user and the tenant. Public widgets that serve anonymous visitors rely on partitioned state and ask for storage access only where a signed-in experience pays for the prompt.

**Versions.** `release` follows 1,000 host sites for two years of 24 releases, 4 with breaking changes to the host-facing API and 4 with security fixes. Hosts take 1 to 180 days to change their integration after being asked, and 20% never do.

- **One URL that always serves the latest version**: every host gets every fix at once, and every breaking change: 366.3 days broken per host, most of them on hosts that never update.
- **Each host pins an exact version**: nothing breaks, but fixes arrive only when a host upgrades: 427.1 days per host without a released fix, and all 24 releases stay served.
- **The major version in the URL, with fixes for old majors for 12 months**: nothing breaks, 21.3 days per host without a fix (hosts still on a major after its support ended), and up to 4 majors live at once.
- **One URL, with the host naming the API version it was built against**: the widget keeps old behavior for hosts that ask for it, the way Stripe uses an account's default API version unless a request's `Stripe-Version` header names another. Nothing breaks and no fix is missed, at the cost of 5 behaviors kept in one build.

## The code

- [`hosts`, `EMBED`, `embed`](embeddable-widgets.ts): how the widget is embedded
- [`visitors`, `SIGNIN`, `signIn`](embeddable-widgets.ts): how the widget knows who is signed in
- [`integrators`, `VERSIONS`, `release`](embeddable-widgets.ts): how versions reach host sites

## Run it

```bash
npx tsx chapters/part-24/124-embeddable-widgets/demo.ts
npx vitest run 124-embeddable-widgets
```

<!-- demo-output:start -->
```text
MODEL: a support-chat and analytics widget that customers embed in their own sites and apps
[1/3] 1,000 host pages; 40% style elements by tag, 20% set unexpected inherited fonts, 8% patch built-ins, 35% need a taller widget
how the widget is embedded                          hosts where it looks wrong  hosts it breaks  script collisions  hosts whose scripts can read it
--------------------------------------------------  --------------------------  ---------------  -----------------  -------------------------------
a script adds the widget's markup to the host page  532                         153              77                 1000
a script attaches the widget in a shadow root       185                         0                77                 1000
an iframe with a fixed height                       335                         0                0                  0
an iframe that reports its height with postMessage  0                           0                0                  0
[2/3] 10,000 visitors; 35% on browsers that block third-party cookies; 70% already signed in on the widget's site; 1-6 host sites each
how the widget knows who is signed in                      visits stuck signed out  sign-ins and prompts per visitor  needs work on each host's server
---------------------------------------------------------  -----------------------  --------------------------------  --------------------------------
a normal cookie from the widget's own site                 37.8%                    0.19                              no
a partitioned cookie: sign in again inside each host site  0.0%                     3.48                              no
ask for storage access when the person clicks              0.0%                     1.63                              no
the host's server hands the widget a short-lived token     0.0%                     0.00                              yes
[3/3] 1,000 host sites over two years; 24 releases, 4 with breaking changes and 4 with security fixes; 20% of hosts never update
how versions reach host sites                                     days broken per host  days without a released fix, per host  versions kept working
----------------------------------------------------------------  --------------------  -------------------------------------  ---------------------
one URL that always serves the latest version                     366.3                 0.0                                    1
each host pins an exact version                                   0.0                   427.1                                  24
the major version in the URL; old majors get fixes for 12 months  0.0                   21.3                                   4
one URL; the host names the API version it was built against      0.0                   0.0                                    5

RESULT: adding markup to the host page looked wrong on 532 of 1,000 hosts and broke 153; a shadow root cut that to 185 and 0 but still shared scripts with the host (77 collisions); an iframe isolated both, and reporting its height fixed the 335 hosts where a fixed frame cut it off
        a normal cookie left 37.8% of visits stuck signed out; a partitioned cookie fixed that at 3.48 sign-ins per visitor; storage access needed 1.63 prompts; a token from the host's server needed none but needs work on every host
        always serving the latest version broke each host for 366.3 days; pinning exact versions left hosts 427.1 days without a released fix; majors in the URL cut that to 21.3 with 4 majors live at once; a host-named API version broke nothing and missed no fix at the cost of 5 behaviors in one build
```
<!-- demo-output:end -->

## Trade-offs

An iframe costs a separate document: more memory, a second load, focus and scroll handling across the frame boundary, and accessibility work so screen readers move into the frame naturally. Modals and popovers that should cover the host page cannot escape the frame without the loader's help. Shadow DOM is lighter and inherits the host's theme for free, which suits widgets meant to look native, but it gives no security boundary. Partitioned cookies protect privacy at the cost of a sign-in per host; a storage access prompt can only follow a click, and it costs trust when that click was not asking to sign in. Host tokens are the smoothest path and the most work to sell, because each customer must build an endpoint. Keeping old behaviors behind a version name makes the code carry its history; set a retirement policy before the list grows.

**Model limits:** host page traits are independent; a shadow root stops every host selector and leaks every inherited property; an iframe that reports its height is never cut off; every blocked browser blocks the same way and storage access is granted when asked; Chrome visitors who allow third-party cookies stay signed in; hosts take the same time to update for every release; supported majors get every fix; a host-named API version keeps every old behavior exactly.

## How it's done in production

- [MDN: Third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies): what each browser blocks by default
- [MDN: Partitioned cookies (CHIPS)](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies/Partitioned_cookies): the partition key and the `Secure` requirement
- [MDN: Storage Access API](https://developer.mozilla.org/en-US/docs/Web/API/Storage_Access_API): `hasStorageAccess`, `requestStorageAccess` and the user gesture rule
- [Privacy Sandbox: update on plans](https://privacysandbox.google.com/blog/update-on-plans-for-privacy-sandbox-technologies): Chrome keeps third-party cookie choice; which APIs stay and which retire
- [MDN: Window.postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage): target origins and checking `event.origin`
- [MDN: Element.attachShadow](https://developer.mozilla.org/en-US/docs/Web/API/Element/attachShadow) and [ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver): the pieces of the shadow root and auto-height approaches
- [Stripe API versioning](https://docs.stripe.com/api/versioning): pinning behavior to a named version
- [WebKit tracking prevention](https://webkit.org/tracking-prevention/): Safari's rules for third-party storage

## Interview angle

1. How would you embed a widget in pages you do not control? *Hint:* An iframe for isolation, a small loader on the host, and a versioned message protocol: 0 broken hosts against 153. *Follow-up:* When would you choose a shadow root instead?
2. What does a shadow root isolate, and what does it not? *Hint:* Selectors in both directions, but not inherited properties or the shared JavaScript realm: 185 hosts looked wrong and 77 had collisions. *Follow-up:* Why is a closed shadow root not a security boundary?
3. How do you size an iframe to its content? *Hint:* A ResizeObserver in the frame posts its height; the loader sets it: 335 cut-off hosts down to 0. *Follow-up:* How do you keep that from causing layout shift?
4. How should a widget validate messages? *Hint:* Exact origin, expected source, protocol name, supported version, known type, in that order. *Follow-up:* Why is a suffix match on the origin dangerous?
5. How does a widget keep people signed in when third-party cookies are blocked? *Hint:* Partitioned cookies, storage access on a click, or a token from the host: 37.8% of visits stuck signed out with plain cookies. *Follow-up:* Which would you pick for an embedded analytics product sold to companies?
6. What is the partition key for a partitioned cookie? *Hint:* The top-level site, scheme included, so `a.github.io` and `b.github.io` are different partitions. *Follow-up:* Why does the public suffix list matter here?
7. How should a widget ship new versions to thousands of hosts? *Hint:* Never break a URL hosts already use: latest-only broke each host for 366.3 days, exact pins left 427.1 days without fixes. *Follow-up:* How would you retire an old major?
8. What belongs in the loader script that runs on the host page? *Hint:* Creating the frame, passing configuration, relaying size and events, nothing that reads the host page. *Follow-up:* How would you keep its size and its CSP needs small?

## Red flags

- Widget markup injected straight into the host page
- `postMessage(data, "*")` with anything private in it
- An origin check with `endsWith` or `includes`
- A sign-in that depends on third-party cookies
- A storage access prompt on a click that was not asking to sign in
- One URL that ships breaking changes to every host at once
- No list of which hosts run which version

## Challenges

1. **`checkMessage`**: given a message event `{ origin, source, data }` and a policy `{ origins, source, protocol, versions, types }`, return `{ ok: true, version, type, payload }` or `{ ok: false, reason }`. Check in order: the origin is exactly one of `origins` and never `"null"` (`"wrong origin"`); `source` matches when the policy gives one (`"wrong source"`); `data` is an object whose `protocol` equals the policy's (`"not ours"`); `data.version` is a `"major.minor"` string whose major is in `versions` (`"unsupported version"`); `data.type` is one of `types` (`"unknown type"`). `version` in the result is the major as a number.
2. **`cookiesFor`**: given a cookie jar of `{ name, host, secure, partition? }`, a request `{ url, topLevel, blockThirdParty }` and a list of public suffixes, return the names of the cookies the request carries, in jar order. A cookie goes only to its exact host, and a `secure` one only over HTTPS. A site is the scheme plus the registrable domain: the longest listed suffix that ends the hostname (or its last label) plus one more label. A partitioned cookie is sent only if it is `secure` and its `partition` equals the site of `topLevel`. Any other cookie is sent when the request's site equals the top-level site, or when third-party cookies are not blocked.

```bash
npx vitest run --config vitest.challenges.config.ts 124-embeddable-widgets
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-24/124-embeddable-widgets).

## Go further

- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): sandbox flags and what a frame can reach
- [Chapter 49](../../part-14/49-deployment-skew-and-versioning/) (deployment skew and versioning): old clients talking to new servers
- [Chapter 69](../../part-16/69-web-components-and-shadow-dom/) (web components and shadow DOM): what the shadow boundary does
- [Chapter 76](../../part-17/76-privacy-and-consent-architecture/) (privacy and consent architecture): what an embedded widget may store
- [Chapter 123](../123-payment-pages-and-script-integrity/) (payment pages and script integrity): the same problem from the host's side
