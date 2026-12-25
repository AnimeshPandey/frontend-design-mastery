# 137 · Browser Extensions

> Level: L6 · Part 26 · Builds on: 36, 74, 129

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/137-browser-extensions/).
<!-- casebook:end -->

## The problem

Every threat model in Part 25 assumed the browser was on your side. Extensions break that assumption. An extension with host access to every site can run a content script in your pages, read and change their DOM, and with the right permissions export your cookies through an API that never touches your page. Its users installed it for something unrelated, and its next update may come from whoever bought it or stole its developer's account.

In the demo, 1023 of your 100,000 users run an extension that ships a malicious update during the year. Where your app keeps its session decides what that update gets: with tokens in localStorage, 686 sessions are usable from the attacker's machine. The same company also ships its own extension, so the chapter looks at the problem from both sides: the extensions your users run, and the permissions and messaging of the one you build.

## How it works

![Diagram: your users' extensions, then the extension you ship, then page to extension messages](diagram.svg)

`users` gives each of 100,000 users some extensions with access to every site, each with a 1% yearly chance of a malicious update. A quarter of the bad ones also hold the `cookies` permission. Each stays live for a few days, and whether it runs in one of your tabs depends on how often that user opens your app.

`exposure` scores four places to keep the session. Tokens in localStorage are read only when a content script runs in your tab, so 686 users lost them, and each stolen refresh token works from anywhere. An HttpOnly cookie hides the session from page script but not from the `chrome.cookies` API, which needs the `cookies` permission plus host permissions and returns HttpOnly cookies too. That cut off-device sessions to 263 but raised takeovers to 774, because the export needs no visit. Binding the cookie to the device (chapter 131) made exported cookies expire quickly, which the model counts as 0 off-device sessions. The extension could still act inside an open tab, so 686 accounts stayed open to takeover. Only a passkey step-up for email, recovery and payout changes brought takeovers to 0, since an extension cannot complete a passkey ceremony without the user's touch, biometric or PIN. The 686 users whose data the extension read in the tab stay exposed under every option: nothing on the page side stops a script that shares your DOM.

`ship` turns to your own extension, used by 10,000 people. Host access and content scripts on every site let a compromised update read 301 sites per user with no click, and the install prompt warns accordingly: the demo assumes 4500 installs per 10,000 store visitors against 6000 for narrower prompts. Host access to your own domains only cut standing access to 2 sites, but 25% of tasks became impossible. Adding `activeTab`, which grants a tab only after the user invokes the extension and only until that tab navigates to another origin or closes, brought those tasks back for 10 clicks a month. Optional host access the user grants per site raised standing access to 4 sites and cut the clicks to 2.5.

`reach` and `triggered` cover pages that send requests to your extension. Acting on every window message let hostile pages, frames and scripts trigger it for an expected 1966 users. Checking `event.source === window`, as Chrome's content-script example does, dropped framed attackers but still accepted 833, because any script running in the top page passes that check. Declaring `externally_connectable` with only your origins cut it to 465, all through a compromised third-party script on your own site. A confirm in the extension's own popup for sensitive actions brought silent triggers to 0, at 12 confirmations a year.

## The code

- [`users`, `STORES`, `exposure`, `expose`](browser-extensions.ts): what a malicious extension gets, by where the app keeps its session
- [`extUsers`, `SHIP`, `ship`](browser-extensions.ts): standing access, clicks and lost tasks for your own extension's permissions
- [`reach`, `MESSAGES`, `triggered`, `messages`](browser-extensions.ts): which pages can make your extension act

## Run it

```bash
npx tsx chapters/part-26/137-browser-extensions/demo.ts
npx vitest run 137-browser-extensions
```

<!-- demo-output:start -->
```text
MODEL: a web app whose users run extensions, and the extension the same company ships
[1/3] 100,000 of your users; any of their extensions with access to every site can turn malicious in an update
where the app keeps its session                                users whose data was read  sessions usable from another machine  accounts that could be taken over
-------------------------------------------------------------  -------------------------  ------------------------------------  ---------------------------------
access and refresh tokens in localStorage                      686                        686                                   686
an HttpOnly session cookie                                     774                        263                                   774
an HttpOnly cookie bound to the device                         686                        0                                     686
plus a passkey step-up for email, recovery and payout changes  686                        0                                     0
[2/3] Shipping your own extension: 10,000 users, what a compromised update reaches on day one
permissions                                                 installs per 10,000 store visitors (assumed)  sites readable per user without a click  extra clicks per user a month  tasks it cannot do (%)
----------------------------------------------------------  --------------------------------------------  ---------------------------------------  -----------------------------  ----------------------
host access and content scripts on every site               4500                                          301                                      0                              0
host access to your own domains only                        6000                                          2                                        0                              25
your domains plus activeTab: other tabs only after a click  6000                                          2                                        10                             0
plus optional host access the user grants per site          6000                                          4                                        2.5                            0
[3/3] Your extension accepts requests from web pages; each of your site's 6 third-party scripts has a 1% yearly chance of a 3-day compromise
what the extension accepts                                         expected users whose extension a hostile page triggered  confirmations per user a year
-----------------------------------------------------------------  -------------------------------------------------------  -----------------------------
act on every window message                                        1966                                                     0
only messages where event.source === window                        833                                                      0
externally_connectable limited to your origins                     465                                                      0
plus a confirm in the extension's own popup for sensitive actions  0                                                        12

RESULT: 1023 of 100,000 users ran a malicious extension; tokens in localStorage let 686 sessions be used elsewhere; an HttpOnly cookie 263 and 774 takeovers, against 686 for localStorage, because the cookies API needs no visit; binding the cookie to the device made it 0 and 686; a passkey step-up made takeovers 0 while 686 users still had data read
        access to every site let a compromised update read 301 sites per user with 4500 installs; your own domains only 2 sites but 25% of tasks impossible; adding activeTab kept 2 and cost 10 clicks a month; per-site grants 4 sites and 2.5 clicks
        acting on every message let hostile pages trigger 1966 users' extensions; checking event.source still 833; externally_connectable for your origins 465, all through a compromised script on your own site; a confirm in the popup 0 for 12 confirmations a year
```
<!-- demo-output:end -->

## Trade-offs

Against other people's extensions, a web app controls only what it keeps and what it lets a session do. HttpOnly cookies are still right against cross-site scripting, but they do not stop an extension with the `cookies` permission, so pair them with device binding where the browser supports it, and put step-up on the few actions that turn a stolen session into a stolen account. The cost is friction on those actions and engineering for two session paths while device binding is not universal. Nothing stops an extension from reading what your page shows; for data that must not leave the screen, the defense is to not render it.

For your own extension, narrow permissions cost features and clicks and buy a smaller blast radius, a gentler install prompt and a store review that may be faster. Chrome's review guide says reviews may take longer for broad host patterns such as `<all_urls>`, and its permissions guide says changing host patterns in an update shows users a new warning and can disable the extension until they accept, so permissions are hard to widen later. Treat any channel from web pages into the extension as untrusted input: name the origins, validate every message, and confirm sensitive actions in UI the page cannot draw.

**Model limits:** malicious update rates, visit rates, install rates and hostile page rates are assumptions; one malicious extension per user at most; in-tab takeover assumes the user's session is live while the extension runs; device binding is treated as complete, though browser support varies and an extension that keeps exporting each refreshed cookie still gets short-lived use elsewhere; a malicious extension waits for the user to open your app, though it could open the app in a tab itself. The model ignores extensions that inject into the page's main world, where your CSP applies to them.

## How it's done in production

- [Chrome: declare permissions](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions): host permissions, optional permissions granted at runtime, and new warnings when host patterns change
- [Chrome: content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts): isolated worlds that share the DOM but not JavaScript, the `world` option, and messaging through `window.postMessage`
- [Chrome: the activeTab permission](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab): access only after an explicit user gesture, until the tab navigates to another origin or closes
- [Chrome: cookies API](https://developer.chrome.com/docs/extensions/reference/api/cookies): the `cookies` permission plus host permissions, with HttpOnly cookies included
- [Chrome: externally_connectable](https://developer.chrome.com/docs/extensions/reference/manifest/externally-connectable): without `matches`, no web page can connect
- [Chrome Web Store review process](https://developer.chrome.com/docs/webstore/review-process): longer reviews for broad host permissions and sensitive permissions, and no obfuscated code
- [Chrome: match patterns](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns): the syntax both challenges implement
- [Manifest V2 deprecation timeline](https://developer.chrome.com/docs/extensions/develop/migrate/mv2-deprecation-timeline): Chrome 138 in July 2025 disabled Manifest V2 extensions for all users, and Chrome 139 ended the enterprise exception

## Interview angle

1. Can an HttpOnly cookie protect a session from a malicious extension? *Hint:* No: the cookies API returns HttpOnly cookies to an extension with the permission and host access, and it needs no visit; that gave 774 takeovers against 686 for localStorage. *Follow-up:* What does protect it?
2. What does binding the session to the device change? *Hint:* Exported cookies soon stop working elsewhere, 0 off-device sessions, but the extension can still act in an open tab, so 686 accounts stayed open. *Follow-up:* Which actions would you put behind step-up?
3. Your users run extensions you cannot see. What can the app itself do? *Hint:* Keep secrets out of page-readable storage, bind sessions to the device, step up on account-changing actions, and avoid rendering data the screen does not need. *Follow-up:* How would you notice an extension-driven takeover wave?
4. Which permissions would you request for a clipper extension? *Hint:* Your own domains plus `activeTab`, with optional per-site grants: 4 standing sites and 2.5 clicks a month against 301 sites for host access everywhere. *Follow-up:* How do you ask for an optional permission without training users to accept everything?
5. Why are permissions hard to widen later? *Hint:* Changing host patterns in an update shows users a new warning and can disable the extension until they accept, and broad patterns can lengthen store review. *Follow-up:* How would you design the first release to leave room?
6. A content script listens to `window.postMessage` and checks `event.source === window`. Is that enough? *Hint:* It drops framed senders but accepts any script in the page, including third-party ones: 833 expected triggers. *Follow-up:* What would you add?
7. How should a web page talk to your extension? *Hint:* `externally_connectable` with your origins only, a validated message schema, and a confirm in the extension's own UI for sensitive actions; that took triggers from 465 to 0. *Follow-up:* What can a compromised script on your own origin still do?
8. What does the isolated world protect, and what does it not? *Hint:* It keeps the page and the content script from touching each other's JavaScript, but both share the same DOM, so the script can read and change everything the page renders. *Follow-up:* When would an extension run in the main world, and what changes then?

## Red flags

- Tokens in localStorage or sessionStorage, reachable by any script in the page
- Treating HttpOnly as protection against extensions
- Requesting `<all_urls>` for a feature that runs on a click
- A content script that acts on any `message` event, or trusts `event.source` alone
- No step-up on email, recovery or payout changes
- Obfuscated extension code, or an update that widens host access without a plan for the new warning

## Challenges

1. **`matchesPattern`**: match a URL against a Chrome match pattern. The scheme `*` matches only http and https; `*.example.com` matches the domain and any subdomain; a missing port matches every port; `*` in the path matches any characters, tested against the path and query; `<all_urls>` matches http, https and file. Throw an error naming the pattern if a host wildcard is anywhere but the start.
2. **`addedHostAccess`**: given the host patterns before and after an update, return the new patterns, in order, that no earlier pattern covers (counting patterns already added). Paths are ignored for host access; `<all_urls>` covers everything; the scheme `*` covers http and https; a host `*.d` covers `d`, its subdomains and narrower `*.` patterns.

```bash
npx vitest run --config vitest.challenges.config.ts 137-browser-extensions
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-26/137-browser-extensions).

## Go further

- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): the boundary between page and frame that `event.source` checks
- [Chapter 74](../../part-17/74-supply-chain-and-third-party-scripts/) (supply chain and third-party scripts): the compromised script that reached your extension anyway
- [Chapter 129](../../part-25/129-dom-xss-gadgets-and-sanitizers/) (DOM XSS gadgets and sanitizers): validating messages before they reach the DOM
- [Chapter 131](../../part-25/131-session-theft-and-device-bound-sessions/) (session theft and device-bound sessions): the binding that makes exported cookies expire quickly
- [Chapter 138](../138-agentic-browsers-on-your-site/) (agentic browsers on your site): another piece of software acting in your user's tab
