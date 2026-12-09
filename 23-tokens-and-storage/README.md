# 23 · Tokens & Storage

> XSS reads localStorage tokens; httpOnly cookies are invisible to JS.

## The problem

Bearer tokens in `localStorage` are trivial to exfiltrate under XSS. **httpOnly** cookies cannot be read via `document.cookie`, so the same XSS does not steal the session through the JS API (CSRF becomes the complementary threat).

## How it works

![Diagram](../assets/23-tokens-and-storage.svg)

- Model `localStorage` + cookie jar.
- `documentCookie()` omits httpOnly cookies.
- `xssExfiltrate` shows what page JS can steal.

## The code

- [`createBrowserStorage`](tokens-and-storage.ts)
- [`httpOnlyBlocksJsAccess`](tokens-and-storage.ts)

## Run it

```bash
npx tsx 23-tokens-and-storage/demo.ts
npx vitest run 23-tokens-and-storage
```

<!-- demo-output:start -->
```text
SIMULATION: XSS tries to steal session credentials
[1/3] localStorage token vs httpOnly cookie
store                      XSS can read?  detail             
-------------------------  -------------  -------------------
localStorage access_token  true           100%               
httpOnly session cookie    false          blocked by httpOnly
[2/3] What changed
  Page JS can read localStorage — XSS exfils the bearer token.
  httpOnly cookies are invisible to document.cookie in the model.
[3/3] What the numbers mean
  Token placement decides whether XSS becomes full account takeover.

RESULT: localStorage stolen=true; httpOnly stolen=false; document.cookie blocked=true.
        XSS reads localStorage tokens; cannot read httpOnly cookies via the JS API.
```
<!-- demo-output:end -->

## Trade-offs

| | localStorage JWT | httpOnly cookie |
|---|---|---|
| XSS | Token stolen | Not readable via JS |
| CSRF | Usually N/A for bearer | Must mitigate |
| Mobile/WebView | Easy | Cookie rules vary |

## How it's done in production

- OWASP Session Management
- RFC 6265bis / cookie prefixes
- `Secure` + `SameSite`

## Interview angle

1. Where do you store session tokens? *Follow-up:* WebView.
2. Why localStorage fails under XSS.
3. CSRF with cookie sessions.
4. SameSite=Lax vs Strict vs None.
5. Refresh token rotation UX.
6. Silent renew risks.
7. Logout: what must clear?
8. Realtime WS auth interaction.

## Red flags

- JWT in localStorage on XSS-prone apps
- Missing Secure/SameSite
- No CSRF plan for cookies
- Refresh tokens never rotated

## Challenges

1. **`createRefreshRotator`** — rotate + invalidate.
2. **`createCsrfGuard`** — double-submit vs cross-site.

## Go further

- Chapter 22 XSS
- Chapter 28 WS auth
