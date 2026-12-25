# 104 · Desktop Shells and Long-Lived Clients

> Level: L5 · Part 21 · Builds on: 36, 49, 71, 19

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/104-desktop-shells-and-long-lived-clients/).
<!-- casebook:end -->

## The problem

A team-chat product ships a desktop app built on Electron: the web client inside a native shell that adds notifications, a dock badge, downloads and sign-in. Its main process, the privileged Node.js side, has 12 IPC handlers; the web UI needs 8 of them.

Three things go wrong that a website never faces:

- **A script injected into a message becomes a desktop attacker.** The first build exposed `ipcRenderer` to the page, so it could call every handler, and an injected script reached every goal in 200 attempts: running programs, reading files, stealing the session token.
- **Old versions stay open for weeks.** Updates install on restart, and some laptops go weeks without one. At times, installs were 12 releases behind, so the API had to keep 13 versions working.
- **One renderer runs for days.** Small leaks across up to four workspaces crashed the app 327.9 times per 1,000 installs a month, losing unsent drafts each time.

## How it works

![Diagram: renderer, then preload bridge, then main process](diagram.svg)

**Shrink what a page can call.** `exposure` compares four renderer setups against 200 injected payloads, each after one of five goals:

- **Node.js in the page** (`nodeIntegration`) gives a script everything: 200 of 200.
- **Context isolation with `ipcRenderer` exposed** keeps Node.js out of the page, but a script can send any message on any channel, so it still reaches all 12 handlers and 200 of 200 goals. Electron's documentation warns about exactly this.
- **One function per channel the UI needs**, exposed through `contextBridge`, cuts the surface to 8 channels, 3 of them dangerous, and 126 of 200 goals. Three handlers still trust their arguments: `open-external` opens any URL, including ones that launch programs; `save-download` accepts a file name like `../.bashrc`; `fetch-proxy` fetches internal addresses without CORS.
- **Handlers that validate arguments and the sender** stopped all 200. They allow only `https:` links, file names inside the downloads folder, and listed hosts, and they check which frame sent each message.

This is chapter 36's iframe isolation and chapter 71's plugin permissions applied to the app itself. VS Code spent years moving its renderers into Chromium's sandbox, so that a compromised page holds no Node.js at all.

**Decide how far behind a client may fall.** `updates` follows 20,000 installs over 180 days with a release every 14 days. They restart daily (40%), weekly (40%) or about every 45 days (20%).

- **Installing on the next restart**, the default with Electron's `autoUpdater`, kept 67.2% on the latest version. Installs fell up to 12 releases behind, and covering 99.5% of them needed a support window of 13 versions.
- **Asking people to restart** 3 days after a release (they accept on 8% of days) raised that to 74.6% and cut the window to 5 versions.
- **Blocking versions more than 2 releases behind**, a minimum version that the server enforces, cut the window to 3 versions. It cost 24.5 forced updates per 1,000 installs a month. Chapter 49 covers the API side: every supported version is a contract to keep.

**Reload before memory runs out.** `memory` follows the same installs for 30 days, with 1-4 workspaces each leaking an average of 6 MB an active hour:

- **Never reloading** let memory reach 3.94 GB at the 95th percentile, and the renderer crashed 327.9 times per 1,000 installs a month.
- **Reloading while idle overnight above 1.5 GB**, restoring the same view, removed the crashes for 2.6 invisible reloads a month.
- **Discarding hidden workspaces after an hour** cut that to 0.4 reloads and peak memory to 1.55 GB. Slack's desktop rebuild moved from one process per workspace to one process for all of them, to use less memory. Browsers do the same to hidden tabs: in Chrome and Edge, the Page Lifecycle API tells a page when it is frozen and, after a reload, that it was discarded.

## The code

- [`HANDLERS`, `GOALS`, `SHELLS`, `exposure`, `payloads`](desktop-shells-and-long-lived-clients.ts): the IPC surface and what an injected script reaches
- [`restartRates`, `UPDATES`, `updates`](desktop-shells-and-long-lived-clients.ts): update policies and the API's support window
- [`MEMORY`, `memory`](desktop-shells-and-long-lived-clients.ts): memory in a renderer that runs for weeks

## Run it

```bash
npx tsx chapters/part-21/104-desktop-shells-and-long-lived-clients/demo.ts
npx vitest run 104-desktop-shells-and-long-lived-clients
```

<!-- demo-output:start -->
```text
MODEL: a team-chat desktop app; the main process has 12 IPC handlers, the UI needs 8; 20,000 installs that restart daily (40%), weekly (40%) or every 45 days (20%)
[1/3] An injected script in the renderer: what it can call, and which of 200 payload goals it reaches
renderer setup                                    IPC channels the script can call  of them touching files, programs, network or secrets  payload goals reached
------------------------------------------------  --------------------------------  ----------------------------------------------------  ---------------------
Node.js in the page                               all, and Node.js itself           all                                                   200 of 200
context isolation, preload exposes ipcRenderer    12                                6                                                     200 of 200
one preload function per channel the UI needs     8                                 3                                                     126 of 200
the same, handlers validate arguments and sender  8                                 3                                                     0 of 200
[2/3] Updates: a release every 14 days; a restart prompt is accepted on 8% of days; measured over days 90-180
update policy                                    share on the latest version  oldest version seen  versions the API must support for 99.5%  forced updates per 1,000 installs a month
-----------------------------------------------  ---------------------------  -------------------  ---------------------------------------  -----------------------------------------
install on the next restart                      67.2%                        12 releases behind   13                                       0.0
also ask to restart 3 days after a release       74.6%                        9 releases behind    5                                        0.0
also block versions more than 2 releases behind  75.3%                        2 releases behind    3                                        24.5
[3/3] Memory over 30 days: 1-4 workspaces, leaks averaging 6 MB per workspace per active hour, renderer crash at 4 GB
memory policy                                        peak memory, 95th percentile  crashes per 1,000 installs a month  reloads while idle per install a month
---------------------------------------------------  ----------------------------  ----------------------------------  --------------------------------------
all workspaces loaded, never reloaded                3.94 GB                       327.9                               0.0
reload while idle overnight above 1.5 GB             1.74 GB                       0.0                                 2.6
the same, hidden workspaces discarded after an hour  1.55 GB                       0.0                                 0.4

RESULT: exposing ipcRenderer let an injected script call all 12 handlers and reach 200 of 200 goals; one function per needed channel cut that to 126, and validating arguments and sender to 0
        installing on restart left 67.2% on the latest version and clients 12 releases behind; asking to restart raised that to 74.6%, and blocking versions over 2 behind cut the API's support window to 3 versions at 24.5 forced updates per 1,000 installs a month
        never reloading crashed 327.9 times per 1,000 installs a month; reloading while idle cut that to 0.0, and discarding hidden workspaces cut idle reloads from 2.6 to 0.4 a month and peak memory from 1.74 GB to 1.55 GB
```
<!-- demo-output:end -->
## Trade-offs

Narrow preload functions mean every new native feature needs a new channel, a handler and a review, which slows the teams who want them. Strict validation will reject some legitimate input (a link to an internal tool, a download name with odd characters), so the rules need an owner. Restart prompts annoy people in the middle of work, and forced updates interrupt them; both buy a smaller support window. A reload while idle must restore scroll position, drafts and open threads exactly, or people notice. Discarding hidden workspaces makes switching back slower.

**Model limits:** five payload goals of equal weight; handlers either validate everything or nothing; restart habits fixed per install; updates downloaded instantly on release day; memory that grows linearly with active hours and never with idle ones; a crash at exactly 4 GB; one active workspace at a time.

## How it's done in production

- [Electron: security](https://www.electronjs.org/docs/latest/tutorial/security): the checklist, including `openExternal` with untrusted content and validating the sender of every IPC message
- [Electron: context isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation): `contextBridge`, and why exposing `ipcRenderer.send` lets any website send arbitrary messages
- [Electron: process model](https://www.electronjs.org/docs/latest/tutorial/process-model): main and renderer processes, and preload scripts
- [Electron: autoUpdater](https://www.electronjs.org/docs/latest/api/auto-updater): updates through Squirrel, or MSIX on Windows, applied the next time the app starts
- [VS Code: migrating to process sandboxing](https://code.visualstudio.com/blogs/2022/11/28/vscode-sandbox): moving Node.js out of every renderer
- [Slack: rebuilding Slack on the desktop](https://slack.engineering/rebuilding-slack-on-the-desktop/): from one Electron process per workspace to one for all
- [Chrome: Page Lifecycle API](https://developer.chrome.com/docs/web-platform/page-lifecycle-api): pages frozen or discarded when resources are short

## Interview angle

1. Why is an XSS worse in a desktop app than on a website? *Hint:* The page can reach the main process; with `ipcRenderer` exposed, an injected script reached 200 of 200 goals. *Follow-up:* Which Electron settings change that?
2. What should a preload script expose? *Hint:* One function per operation the UI needs, never `ipcRenderer` itself. *Follow-up:* How do you review a new channel?
3. Why validate in the main process if the preload is narrow? *Hint:* The narrow surface still reached 126 of 200 goals through three trusting handlers. *Follow-up:* What would you allow `openExternal` to open?
4. Why check the sender of an IPC message? *Hint:* A page the window navigates to gets the same preload functions, and iframes can send IPC messages in some setups. *Follow-up:* How do you know which frame sent a message?
5. How many old versions must your API support? *Hint:* Measure what installs actually run; installing on restart left them 12 releases behind. *Follow-up:* How would you report that in a dashboard?
6. When would you force an update? *Hint:* A minimum version 2 releases back cut the window to 3 versions for 24.5 forced updates per 1,000 installs a month. *Follow-up:* What must the forced-update screen never lose?
7. How do you handle leaks in a renderer that runs for weeks? *Hint:* Fix them, and also reload while idle above a threshold: crashes fell from 327.9 to 0 per 1,000 installs a month. *Follow-up:* What state must a reload restore?
8. One process per workspace, or one for all? *Hint:* Separate processes isolate crashes but multiply memory; Slack moved to one. *Follow-up:* How would you keep one workspace's leak from affecting the others?

## Red flags

- `nodeIntegration` on, or context isolation off
- A preload script that exposes `ipcRenderer`
- IPC handlers that trust their arguments or never check the sender
- `shell.openExternal` with a URL from a message
- No minimum supported version for desktop clients
- A renderer nobody has watched for more than a day

## Challenges

1. **`ipcAudit`**: audit an app's settings, preload exposures and handlers. Report `node-integration`, `no-context-isolation` and `raw-ipc` (critical), `no-sandbox` (high), and `unknown-channel` (low) for an exposed function with no handler. The script can reach every handler if Node.js is in the page, isolation is off or raw IPC is exposed; otherwise only the exposed channels. For each reachable handler that is not `ui`, report `unvalidated-args` (high) and `unchecked-sender` (medium) where it lacks that check. The risk is the worst severity found, or `none`.
2. **`supportWindow`**: given how many installs run each version, return the newest versions that together cover at least the target share, the oldest of them, and the share covered. Sort by semantic version: a pre-release such as `2.0.0-rc.1` comes before `2.0.0`, and numeric parts compare as numbers. Ignore versions with no installs.

```bash
npx vitest run --config vitest.challenges.config.ts 104-desktop-shells-and-long-lived-clients
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-21/104-desktop-shells-and-long-lived-clients).

## Go further

- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): the same boundary between trusted and untrusted code, in the browser
- [Chapter 49](../../part-14/49-deployment-skew-and-versioning/) (deployment skew and versioning): keeping old clients working against a new API
- [Chapter 71](../../part-16/71-plugin-and-extension-architecture/) (plugin and extension architecture): permissions for code you did not write
- [Chapter 19](../../part-04/19-memory-leaks/) (memory leaks): finding the leaks that a reload only hides
