# Interview 35 · Design a secure document collaboration suite

> 45-minute frontend system design mock. Level: L6. Chapters: 128, 129, 132, 135.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Who shares with whom, what users can paste and upload, previews, search, embeds, compliance |
| Estimate | 5 | Tenants, documents, uploads a day, shared links, third-party scripts, release cadence |
| API and client model | 5 | Document API, file serving, search, sharing, CSP and reporting, version endpoint |
| Component tree | 10 | Editor, comments, file previews, search, share dialog, admin security console |
| Deep dives | 15 | User content that cannot run as the app, a search that does not leak to other sites, uploads on their own origins, getting a bad build out |
| Wrap | 5 | Rollout, detection, what is out of scope |

## Clarifying questions

1. Who uses it? → 8,000 companies, from startups to banks; documents are shared inside a company and with outside guests by link.
2. What can people put in a document? → Rich text, pasted HTML from other apps, images, tables, mentions and embedded files of any type.
3. Do we preview files? → Yes: images, PDFs and HTML exports open in the browser; everything else downloads.
4. Is there search? → Full-text search across everything the person can see, with instant results as they type.
5. Can documents be embedded elsewhere? → Read-only embeds on customers' intranets and in a few partner tools; editing is never embedded.
6. What runs on our pages besides our code? → An error tracker, a support chat widget and a product analytics script.
7. What do security-minded customers ask for? → Proof that one tenant's content cannot attack another's users, audit logs, and an incident process that covers the browser.
8. How often do we ship? → Several times a day; tabs stay open for days, and an offline mode keeps documents in a service worker cache.
9. Which browsers? → Current Chrome, Edge, Firefox and Safari, including managed enterprise builds a few versions behind.

## Client-cost estimate

- **Tenants and people:** 8,000 tenants, 2 million people, 300,000 signed in at peak.
- **Content:** 400 million documents; 1.5 million uploads a day, 0.1% of them hostile on a bad day.
- **Search:** 20 million queries a day, each a cross-origin-readable request if we are careless.
- **Embeds:** 40,000 intranet pages frame read-only documents.
- **Releases:** 6 a day; at any moment about 15% of open tabs run a build more than a day old.

## API and client model

- `GET /api/docs/:id` returns the document model (not HTML); the client renders it, so no stored HTML ever reaches `innerHTML` unsanitized.
- `POST /api/docs/:id/ops` sends edits; pasted HTML is converted to the document model on the client after sanitizing.
- `GET /api/search?q=` refuses cross-site requests by Fetch Metadata and returns the same shape and status for zero or many results.
- `GET https://<file-id>.files-usercontent.example/:token` serves each file from its own origin on a separate registrable domain, with `nosniff`, `Content-Security-Policy: sandbox` and a short-lived capability token.
- `GET /version` returns `{ latest, revoked, minimum }`; every API request carries the build id in a header.
- CSP with Trusted Types enforced and `report-to` pointing at a collector the security team watches.

## Component tree

```text
App shell (version check, service worker, CSP and Trusted Types policies)
  DocumentEditor (document model, sanitizing paste, mentions)
    CommentsPanel (plain text and mentions only)
    FileCard (thumbnail from the sandbox domain, open or download)
  FilePreview (sandboxed iframe on the file's own origin)
  SearchBox (results list, same response for none or many)
  ShareDialog (guests, link scope, expiry)
  EmbedView (read-only, framed only by registered intranets)
  AdminSecurityConsole (audit log, sessions, CSP reports, incident banner)
```

## Deep dives

- [129 DOM XSS, gadgets and sanitizers](../chapters/part-25/129-dom-xss-gadgets-and-sanitizers/): a sanitizer with ids, names and `data-` attributes left in let clobbering and framework gadgets through, and only prefixing ids and dropping `data-` attributes cut malicious pasted comments to 30; a lint rule still left 21 exploitable sinks after a year, report-only Trusted Types left 10, and named policies with a sanitizing default policy left 0. So pasted HTML becomes our document model, Trusted Types are enforced with a short list of named policies, and the remaining sinks are in code review's checklist.
- [132 hosting untrusted content](../chapters/part-25/132-hosting-untrusted-content/): serving files with extension types and nosniff from the app origin still ran SVGs, CSP sandbox headers left 491 through routes that forgot them, a subdomain still let uploads forge same-site requests, and only one origin per file allowed none; signature checks still accepted 103 polyglots and rejected 976 HEIC photos. So every file gets its own origin on a separate domain, images are re-encoded after applying their orientation, and previews never use the app's cookies.
- [128 XS-Leaks and side channels](../chapters/part-25/128-xs-leaks-and-side-channels/): with no checks, attacker pages learned 899.7 answers per 1,000 probes; framing protections and COOP left 64.9, all from timing; uniform search responses left only timing, which stole 28 codes and guessed 996 wrong; enforcing isolation everywhere at once broke 184 endpoint-days of real traffic. So search refuses cross-site requests, responses look the same whatever they contain, and Fetch Metadata rolls out by route inventory with the embed routes exempted.
- [135 browser incident response](../chapters/part-25/135-browser-incident-response/): CSP violation reports cut exposure from customer-report levels to 456 hours across 40 incidents and found 30 within an hour; integrity hashes prevented 16 third-party incidents outright. So the support widget and analytics script carry integrity hashes, the CSP report stream has an owner and an alert, and the runbook revokes builds, ships a skip-waiting service worker and revokes sessions by build id.

## Accessibility and security

The editor is a real document with headings and landmarks, comments are a list with labelled actions, and the share dialog traps focus correctly and returns it. File previews in frames carry titles and a keyboard path to download. Security work stays out of the way: sanitizing keeps headings and links, the version check saves drafts before reloading, and the incident banner is announced to screen readers. Guests get links scoped to one document with an expiry, and embeds are read-only and framed only by registered sites.

## Wrap

Treat every byte from users as hostile and give it no authority: render a document model instead of HTML, enforce Trusted Types, serve files from their own origins, make search look the same to other sites, and keep the browser side of incident response ready before it is needed. Watch CSP and Trusted Types reports, file-serving routes without the headers, cross-site requests refused by route, and how many tabs run revoked builds.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Converts pasted HTML to the document model with a sanitizer configured against clobbering.
- **Senior:** Serves previews in sandboxed frames with correct headers and accessible download paths.
- **Senior:** Writes the version check that saves drafts and reloads revoked builds.
- **Staff:** Designs per-file origins, capability tokens and their expiry.
- **Staff:** Rolls out Trusted Types and Fetch Metadata by inventory without breaking embeds.
- **Staff:** Designs build ids on requests and scoped session revocation.
- **Principal:** Sets the tenant isolation promise and what evidence customers get.
- **Principal:** Owns the browser incident runbook and its drills.
- **Principal:** Decides which third-party scripts the suite allows at all.

## Red flags

- Stored HTML rendered with `innerHTML` after a server-side regex
- Uploaded files served from the app origin or a subdomain of it
- One shared origin for every tenant's files
- A search endpoint that answers 404 for no results to any site
- Trusted Types left in report-only mode for good
- No way to tell which build a tab or request came from

## Follow-ups

1. How would you let a customer's own admins add an approved script to their tenant?
2. How would you support editing an embedded document without opening up clickjacking?
3. What changes if a customer requires documents never to touch our servers unencrypted?
4. How would you test that a new file type cannot run script anywhere?
5. A pasted table from a spreadsheet loses its formatting after sanitizing. What do you do?
6. How do you prove to an auditor that the last incident's bad build is gone from every browser?
