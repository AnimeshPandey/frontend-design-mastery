# Part 5: Security basics

Chapters 22 to 24. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 22 | [22 · XSS & Safe HTML](22-xss-safe-html/) | innerHTML execs=1; textContent execs=0. |
| 23 | [23 · Tokens & Storage](23-tokens-and-storage/) | localStorage stolen=true; httpOnly stolen=false; document.cookie blocked=true. |
| 24 | [24 · CSP & Trusted Types](24-csp-and-trusted-types/) | inline blocked=true; string sink rejected=true; TrustedHTML assigns=1. |
