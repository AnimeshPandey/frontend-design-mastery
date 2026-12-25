# 132 · Hosting Untrusted Content

> Level: L6 · Part 25 · Builds on: 36, 122, 129

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/132-hosting-untrusted-content/).
<!-- casebook:end -->

## The problem

A project tool lets people attach files to tasks and paste images into comments. Someone uploads `invoice.svg`, which contains a `<script>`, and posts the link in a shared task. Everyone who opens it runs that script on `app.example.com`, signed in. The team switches attachments to a new `files.example.com` subdomain and the script can no longer read the app's host-only session cookie, but it can still send requests that carry the app's `SameSite=Lax` cookies, because a subdomain is the same site. It can also read every other attachment on `files.example.com`, because they all share one origin.

Every product that stores files, renders user HTML, previews documents or shows images from other sites hosts content its authors do not control. Sanitizing markup (chapter 129) covers text the app renders itself. Files are different: the browser decides how to treat a response from its headers and sometimes its bytes, and anything that runs gets the authority of the origin it was served from. The decisions are where files are served from, which headers go with them, what to check and rewrite on the way in, and how to show content that lives on someone else's server.

## How it works

![Diagram: upload, then checks, then sandbox origin](diagram.svg)

**Where uploads are served from.** `serving` follows 10,000 malicious uploads a month: HTML pages (45%), SVGs with script (35%), and HTML named as an image and uploaded with a `text/html` type (20%). 60% try to act as the user in the app and 40% try to read other people's files. 5% of them are reached through a route that forgot the headers, such as a thumbnail service or an old export. 20,000 legitimate HTML files a month are things people want to preview.

- **App origin, Content-Type from the upload**: all 10,000 ran as the app.
- **App origin, type from the extension, `X-Content-Type-Options: nosniff`, HTML as a download**: 3,800 still ran, most of them SVGs, because an SVG is an image type and runs script when opened directly; the rest came through routes that forgot the headers. All 20,000 HTML previews became downloads.
- **Plus `Content-Security-Policy: sandbox` on every file route**: the response gets an opaque origin and no script runs. 491 ran anyway through the routes that missed the header, so the protection depends on every file route remembering it.
- **A subdomain of the app's site**: nothing ran as the app and previews work, but 4,890 uploads forged requests that carried `SameSite` cookies, and 3,243 read other people's files. A subdomain can also set cookies for the parent domain, which GitHub gave as a reason for moving Pages from subdomains of `github.com` to `github.io` in 2013.
- **A separate domain, one shared origin**: no forgeries, and the same 3,243 file reads. In the comments on Google's 2012 post, Michal Zalewski described it: an attacker who knows a private document's URL and can host a file in the same origin can steal it.
- **A separate domain, one origin per file, plus CSP sandbox**: 0. Google's 2012 post describes serving high-risk content from `googleusercontent.com`, using random or user-specific subdomains depending on how much isolation unrelated documents need. Private files on such a domain cannot use the app's cookies; Google put a per-document token in the URL instead and noted that such URLs leak more easily than cookies, through the `Referer` header among other paths. In 2023 Google described moving many products off `googleusercontent.com` to random subdomains of a sandbox domain on the Public Suffix List, so each one is its own site.

**What to check on the way in.** `check` follows 100,000 uploads a day: 81% photos, of which 30% carry a GPS location in their metadata and 25% are stored sideways with an orientation flag; 1% of all uploads are HEIC photos from phones named `.jpg`. 0.2% are HTML disguised as images and 0.1% are polyglots, valid images that also contain markup.

- **Trust the extension**: 319 disguised files and polyglots accepted, and 24,495 photos served with the uploader's location.
- **Check that the file signature matches the extension**: 103 polyglots still accepted, because they really are images, and 976 legitimate HEIC photos rejected. OWASP says signature checks should not be used on their own, and that the Content-Type sent with an upload can be spoofed.
- **Decode and re-encode images, dropping all metadata**: 6 accepted, the polyglots whose payload survived re-encoding, and no locations served. 20,154 photos are now sideways, because the orientation flag was metadata too. OWASP says rewriting does not guarantee that all malicious content is removed, and Google's security team built images that keep a chosen string after re-encoding, which is why re-encoded files still go to a sandbox domain.
- **Apply the orientation first, then re-encode and drop metadata**: the same 6 accepted, no locations, nothing sideways.

**Images from other sites.** `remote` follows 100,000 views a day of comments with images from other servers; 2% of views include a tracking image unique to the reader, and 5% are images that change, such as build status badges.

- **Load them directly**: 100,000 viewer IP addresses sent to image hosts, and 2,051 opens reported to whoever planted the trackers.
- **Proxy each image when it is viewed**: no IP addresses leave, but the proxy's fetch still reports 2,051 opens. GitHub's Camo proxy gives each image an anonymous URL to hide viewers' browser details.
- **Fetch and store each image when the content is posted**: no IP addresses and no opens, and 4,901 changing images shown stale.
- **Hide remote images until the viewer clicks, then proxy**: 641 opens reported and 69,991 images hidden from people who did not click.

## The code

- [`malicious`, `SERVING`, `runs`, `serving`](hosting-untrusted-content.ts): where and how uploads are served
- [`uploads`, `CHECKS`, `check`](hosting-untrusted-content.ts): checks and rewrites on the way in
- [`views`, `REMOTE`, `remote`](hosting-untrusted-content.ts): showing images from other sites

## Run it

```bash
npx tsx chapters/part-25/132-hosting-untrusted-content/demo.ts
npx vitest run 132-hosting-untrusted-content
```

<!-- demo-output:start -->
```text
MODEL: a project tool where people attach files to tasks and paste images into comments
[1/3] 10,000 malicious uploads a month and 20,000 legitimate HTML files people want to preview
where and how uploads are served                                  ran as the app  same-site requests forged  other people's files read  HTML previews broken
----------------------------------------------------------------  --------------  -------------------------  -------------------------  --------------------
app origin, Content-Type from the upload                          10000           0                          0                          0
app origin, type from the extension, nosniff, HTML as a download  3800            0                          0                          20000
app origin, plus CSP sandbox on every file route                  491             0                          0                          20000
a subdomain of the app's site, type from the extension, nosniff   0               4890                       3243                       0
a separate domain, one shared origin                              0               0                          3243                       0
a separate domain, one origin per file, plus CSP sandbox          0               0                          0                          0
[2/3] 100,000 uploads a day: what checking them on the way in catches
upload check                                                       disguised or polyglot files accepted  photos served with a GPS location  legitimate uploads rejected  photos shown sideways
-----------------------------------------------------------------  ------------------------------------  ---------------------------------  ---------------------------  ---------------------
trust the extension                                                319                                   24495                              0                            0
check the file signature matches the extension                     103                                   24225                              976                          0
decode and re-encode images, dropping all metadata                 6                                     0                                  0                            20154
re-encode after applying the orientation flag, then drop metadata  6                                     0                                  0                            0
[3/3] 100,000 views a day of comments with images from other sites
remote images                                           viewer IP addresses sent to image hosts  opens a tracking image reported  images stale or hidden
------------------------------------------------------  ---------------------------------------  -------------------------------  ----------------------
load remote images directly                             100000                                   2051                             0
proxy each image when it is viewed                      0                                        2051                             0
fetch and store each image when the content is posted   0                                        0                                4901
hide remote images until the viewer clicks, then proxy  0                                        641                              69991

RESULT: serving uploads from the app origin with their own Content-Type ran 10000 as the app; extension types and nosniff left 3800, mostly SVGs; CSP sandbox left 491 on routes that missed the header, and both broke 20000 previews; a subdomain allowed 4890 same-site forgeries and 3243 file reads; a shared separate origin still allowed 3243; one origin per file allowed 0
        trusting extensions accepted 319 disguised files and served 24495 photos with a location; signature checks accepted 103 polyglots and rejected 976 HEIC photos; re-encoding accepted 6 and stripped every location but turned 20154 photos sideways until the orientation was applied first
        loading remote images directly sent 100000 viewer IP addresses to image hosts; a proxy sent none but still reported 2051 opens; storing images at post time reported none and left 4901 changing images stale; click to load reported 641 and hid 69991
```
<!-- demo-output:end -->

## Trade-offs

Headers on the app origin cost nothing to add and fail silently on the one route that forgets them. A subdomain is easy to set up and shares the app's site, so `SameSite` cookies and cookie scoping do not protect the app from it. A separate domain needs its own certificates, routing and access model for private files, and a shared origin on it still lets one file attack another. One origin per file is the strongest and needs wildcard DNS and certificates, plus capability URLs or short-lived per-file tokens for anything private, which leak more easily than cookies. Re-encoding images strips locations and most polyglots, costs CPU and some quality, and changes the file people uploaded. Image proxies hide viewers' addresses and become an open fetcher that needs size limits, type checks and protection against requests to internal addresses.

**Model limits:** malicious kinds and goals come in fixed shares; 5% of malicious uploads reach a route without the headers; every script that runs succeeds; 20,000 HTML files a month are previewed; 30% of photos carry a location and 25% need rotating; 5% of polyglots survive re-encoding; 30% of viewers click to load images; tracking images are unique per reader, so caching never hides an open.

## How it's done in production

- [Google: Content hosting for the modern web](https://security.googleblog.com/2012/08/content-hosting-for-modern-web.html): why sanitizing was not enough, `googleusercontent.com`, per-user subdomains and URL tokens for private files
- [Google: Securely hosting user data in modern web applications](https://security.googleblog.com/2023/04/securely-hosting-user-data-in-modern.html): the 2023 follow-up, with headers for serving inactive files and sandbox domains on the Public Suffix List
- [GitHub: Yummy cookies across domains](https://blog.github.com/engineering/infrastructure/yummy-cookies-across-domains/): cookie tossing from subdomains and the move to `github.io`
- [web.dev: Understanding same-site and same-origin](https://web.dev/articles/same-site-same-origin): why `files.example.com` and `app.example.com` are the same site
- [MDN: CSP sandbox](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox), [X-Content-Type-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options) and [Content-Disposition](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Disposition): the headers on every file response
- [OWASP: File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html): extension allowlists, signatures, rewriting images, generated names and storing files on another host
- [GitHub Docs: About anonymized URLs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-anonymized-urls): the Camo image proxy

## Interview angle

1. Why is serving uploads from a subdomain of your site not enough? *Hint:* It is the same site, so `SameSite` cookies go with its requests and it can set cookies for the parent domain; 4,890 forgeries got through. *Follow-up:* What makes a domain a different site?
2. You moved files to a separate domain. What can one uploaded file still do? *Hint:* Read every other file on that origin; 3,243 reads. *Follow-up:* How would you give each file its own origin?
3. Is `Content-Security-Policy: sandbox` on file responses enough? *Hint:* It stops script on every route that sends it; 491 got through routes that forgot it. *Follow-up:* How would you find those routes?
4. Why are SVG uploads dangerous when PNGs are not? *Hint:* An SVG opened directly is a document and runs script; 3,800 ran with extension types and nosniff, most of them SVGs. *Follow-up:* When is an SVG in an `<img>` tag safe?
5. What does checking the file signature miss? *Hint:* Polyglots, which are valid images; 103 accepted, and 976 HEIC photos rejected. *Follow-up:* What would you do instead?
6. What can go wrong when you strip image metadata? *Hint:* The orientation flag is metadata; 20,154 photos went sideways until it was applied first. *Follow-up:* What other metadata should never leave the server?
7. How do you show images from other sites without leaking who views them? *Hint:* A proxy hides IP addresses but still reveals opens; fetching at post time hides both and goes stale. *Follow-up:* What does the proxy itself need protecting from?
8. How should private files on a sandbox domain be authorized? *Hint:* Not with the app's cookies; capability URLs or short-lived per-file tokens, which leak through `Referer` and logs. *Follow-up:* How long should such a URL live?

## Red flags

- Uploads served from the app's own origin
- Content-Type taken from the upload request
- User files on a subdomain of the main site
- One shared origin for every user's files
- SVG uploads served inline without a sandbox
- Photo uploads served with their original metadata
- The uploaded filename written into headers or storage paths unescaped
- Remote images in user content loaded directly by every viewer

## Challenges

1. **`sniffUpload`**: given the file's bytes and its name, return `{ ok: true, type }` or `{ ok: false, reason }`. The extension (after the last dot, any case) must be `png`, `jpg`, `jpeg`, `gif`, `webp` or `pdf`, otherwise `"extension"`. The bytes must start with that format's signature (`89 50 4E 47 0D 0A 1A 0A`, `FF D8 FF`, `GIF87a` or `GIF89a`, `RIFF` with `WEBP` at byte 8, `%PDF-`), otherwise `"signature"`. Read the first 1024 bytes as Latin-1, case-insensitively; if they contain `<html`, `<script`, `<svg`, `<!doctype`, `<body` or `<iframe`, return `"markup"`. The type is the format's MIME type.
2. **`uploadHeaders`**: given a filename and `{ inline }`, a list of MIME types allowed to display inline, return the response headers. Take the part after the last `/` or `\`, or `download` if that is empty. The type comes from the extension as in challenge 1, `txt` is `text/plain; charset=utf-8`, and anything else is `application/octet-stream`. `Content-Disposition` is `inline` when the type (without parameters) is in `inline`, otherwise `attachment`, followed by `; filename="…"` with every character outside printable ASCII, and every `"` or `\`, replaced by `_`, and `; filename*=UTF-8''…` with the name percent-encoded, including `!'()*`. Always add `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`.

```bash
npx vitest run --config vitest.challenges.config.ts 132-hosting-untrusted-content
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-25/132-hosting-untrusted-content).

## Go further

- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): sandboxed frames for previews inside the app
- [Chapter 122](../../part-24/122-bulk-imports-and-operations/) (bulk imports and operations): the upload flow these checks sit in
- [Chapter 129](../129-dom-xss-gadgets-and-sanitizers/) (DOM XSS, gadgets and sanitizers): user markup rendered by the app itself
- [Chapter 128](../128-xs-leaks-and-side-channels/) (XS-Leaks and side channels): what a cross-site page can still learn
- [Chapter 135](../135-browser-incident-response/) (browser incident response): cleaning up after a malicious file was served
