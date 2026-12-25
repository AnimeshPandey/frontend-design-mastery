# 133 · Account Takeover and Abuse Defense

> Level: L6 · Part 25 · Builds on: 75, 115, 131

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/133-account-takeover-and-abuse-defense/).
<!-- casebook:end -->

## The problem

A business app's support queue fills with "I didn't change my payroll details" tickets. Someone had bought a list of a million email and password pairs from other sites' breaches and tried each one once, from residential proxy addresses that each sent about ten attempts a day. The rate limits per IP address and the five-strike lockout never fired, and about 1% of the pairs worked, because people reuse passwords. The same week, a bot farm opened 50,000 free accounts to send spam invites, and the sign-in form's "No account with that email" message had already told the attackers which addresses to try.

Account takeover and sign-up abuse are fought at the forms the frontend owns: what they say, how fast they answer, which challenges they show and to whom, and what a correct password is allowed to do on its own. Every defense also lands on real people, including those who mistype, share an office IP address, or use a screen reader, so the costs are counted next to the attacks stopped.

## How it works

![Diagram: combo list, then sign-in, then risk checks](diagram.svg)

**Credential stuffing.** `stuffing` runs one day: 1,000,000 stolen pairs, of which 1% work here and 80% of those passwords already appear in public breach lists, and 300,000 real sign-ins.

- **No defense**: 10,034 accounts taken over.
- **Lock an account after 5 failures**: still 10,034, because each account is tried once, and 604 real people locked out after their own typos. OWASP notes that proxy networks can defeat both IP blocklists and rate limiting.
- **Limit failed sign-ins per IP address**: still 10,034, and 3,013 real sign-ins refused from offices and carrier networks that share one address.
- **Refuse passwords found in breach lists and force a reset**: 1,981, the pairs whose passwords were not yet in a public list, at the cost of 35,940 forced resets. NIST SP 800-63B requires checking new passwords against a blocklist of compromised values and forbids forcing periodic changes without evidence of compromise. The Pwned Passwords range API does the check without sending the password: the client sends the first 5 characters of its SHA-1 hash and compares the returned suffixes itself.
- **Plus a step-up when a correct password comes from a new device**: 71 left, attackers who also controlled the victim's email, at 17,963 prompts. OWASP calls multi-factor authentication by far the best defense against most password attacks; passkeys (chapter 75) remove the password entirely.

**Telling attackers who your customers are.** `enumerate` checks 100,000 email addresses, 20% of them customers.

- **Say whether the account exists**: 20,002 identified.
- **One message, but hash the password only for real accounts**: 19,218 identified from response times alone, averaging three tries per address, with 3,305 wrong guesses. OWASP's authentication cheat sheet shows this exact "quick exit" and the fix, which hashes in every case.
- **One message and a hash every time, but sign-up says the email is taken**: 20,002 again, from a different form.
- **Sign-up also answers the same and emails the address**: 0. Someone who already has an account gets an email telling them so, instead of a message on screen.

**Bot sign-ups and challenges.** `challenge` follows a day with 50,000 bot sign-ups and 20,000 from people, 4% of them using assistive technology. A risk score flags 80% of bots and 5% of people; solving services and models pass 40% of visual puzzles; 8% of people and 40% of assistive technology users fail them.

- **No challenge**: 50,000 bot accounts able to send invites.
- **A visual puzzle with an audio fallback for everyone**: 19,992 bots still got through and 1,814 people were blocked, 303 of them using assistive technology. The W3C's note on CAPTCHA describes visual puzzles as a barrier for blind users, audio ones as no equivalent alternative, and both as largely cracked by software; OWASP adds that puzzles can be outsourced to solving services.
- **A risk score, and the puzzle for risky sign-ups**: 26,105 bots got through and 118 people were blocked, because unflagged bots skip the puzzle.
- **A risk score, and limited new accounts instead of a puzzle**: 14,238 bots able to send invites, those the score missed plus those that waited out the limits, and nobody blocked. Limited new accounts cannot send invites or messages until they have aged and been used normally.
- **Plus skip the score for browsers presenting a trust token**: people limited fell from 1,048 to 601, and 703 more bots got through with farmed tokens. Privacy Pass (RFC 9576) lets an issuer vouch for a client with tokens that cannot be linked back to the issuance, and Chrome's Private State Tokens, which Google kept when it retired most of Privacy Sandbox in October 2025, do the same in the browser. A token conveys trust that an issuer already established; it does not establish trust itself.

## The code

- [`attempts`, `people`, `STUFFING`, `stuffing`](account-takeover-and-abuse-defense.ts): credential stuffing defenses and their costs
- [`ENUMERATION`, `enumerate`](account-takeover-and-abuse-defense.ts): what the forms reveal about who has an account
- [`signups`, `CHALLENGES`, `challenge`](account-takeover-and-abuse-defense.ts): bot sign-ups, puzzles, limits and trust tokens

## Run it

```bash
npx tsx chapters/part-25/133-account-takeover-and-abuse-defense/demo.ts
npx vitest run 133-account-takeover-and-abuse-defense
```

<!-- demo-output:start -->
```text
MODEL: a business app's sign-in, password reset and sign-up forms under attack
[1/3] one day: 1,000,000 stolen email and password pairs from 100,000 proxy addresses, and 300,000 real sign-ins
defense                                                         accounts taken over  real sign-ins refused or locked  password resets forced  step-up prompts
--------------------------------------------------------------  -------------------  -------------------------------  ----------------------  ---------------
no defense                                                      10034                0                                0                       0
lock an account after 5 failures                                10034                604                              0                       0
limit failed sign-ins per IP address                            10034                3013                             0                       0
refuse passwords found in breach lists and force a reset        1981                 0                                35940                   0
plus a step-up when a correct password comes from a new device  71                   0                                35940                   17963
[2/3] an attacker checks 100,000 email addresses, 20% of them customers
what the forms reveal                                               customers identified  wrong guesses
------------------------------------------------------------------  --------------------  -------------
say whether the account exists                                      20002                 0
one message, but hash the password only for real accounts           19218                 3305
one message and a hash every time, sign-up says the email is taken  20002                 0
sign-up also answers the same and emails the address                0                     0
[3/3] one day of sign-ups: 50,000 from bots and 20,000 from people, 4% using assistive technology
sign-up defense                                             bot accounts able to send invites  people blocked  of them using assistive technology  people challenged or limited
----------------------------------------------------------  ---------------------------------  --------------  ----------------------------------  ----------------------------
no challenge                                                50000                              0               0                                   0
a visual puzzle with an audio fallback for everyone         19992                              1814            303                                 20000
a risk score, and the puzzle for risky sign-ups             26105                              118             15                                  1048
a risk score, and limited new accounts instead of a puzzle  14238                              0               0                                   1048
plus skip the score for browsers presenting a trust token   14941                              0               0                                   601

RESULT: credential stuffing took over 10034 accounts; locking after 5 failures and limiting per IP address left all 10034 and refused 604 and 3013 real sign-ins; refusing breached passwords cut it to 1981 at 35940 forced resets; a new-device step-up cut it to 71 at 17963 prompts
        saying whether an account exists identified 20002 customers; one message with uneven hashing still identified 19218 by timing, with 3305 wrong guesses; even timing with a revealing sign-up form identified 20002; answering the same everywhere identified 0
        with no challenge 50000 bot accounts could send invites; a puzzle for everyone left 19992 and blocked 1814 people, 303 of them using assistive technology; limiting risky new accounts instead left 14238 and blocked nobody; trust tokens cut the people limited from 1048 to 601 and let 703 more bots through
```
<!-- demo-output:end -->

## Trade-offs

Per-account lockout stops guessing one account's password and does nothing against stuffing, while letting anyone lock a known user out; challenging the account instead of locking it keeps the protection without the denial of service. Per-IP limits catch careless attackers and punish shared networks. Breach-list checks are the cheapest large win and force resets in bulk on the day they launch, so roll them out at sign-in with a clear explanation. Step-up on new devices is the strongest control short of passkeys and adds a prompt to every new laptop and cleared browser. Uniform messages and timing cost a slightly worse sign-up experience for people who forgot they had an account. Puzzles block real people, most of all those using assistive technology, and barely slow bots that pay solving services; limits on what new accounts can do cost bots time without blocking anyone. Trust tokens reduce friction where they exist and are only as good as their issuers.

**Model limits:** stolen pairs, breach-list coverage and email compromise are independent; attackers never repeat an account or exceed per-address limits; 0.2% of people make 5 mistakes, 1% share an address with heavy traffic, 12% use a breached password and 6% sign in from a new device; timing noise is normal with 40 ms spread; risk scores, puzzle pass rates, token coverage and account aging are fixed shares.

## How it's done in production

- [OWASP: Credential Stuffing Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html): multi-factor authentication, why IP limits fail against proxies, breached password checks and when to show CAPTCHAs
- [OWASP: Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html): generic messages and the "quick exit" timing leak
- [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html): password blocklists, no forced periodic changes, and a cap of 100 consecutive failures
- [Have I Been Pwned: Pwned Passwords API](https://haveibeenpwned.com/API/v3): the 5-character range query and response padding
- [W3C: Inaccessibility of CAPTCHA](https://www.w3.org/TR/turingtest/): who puzzles exclude and the alternatives
- [RFC 9576: Privacy Pass architecture](https://www.rfc-editor.org/rfc/rfc9576.html), [Chrome: Private State Tokens](https://developer.chrome.com/docs/privacy-security/private-state-tokens) and [Google's October 2025 Privacy Sandbox update](https://privacysandbox.google.com/blog/update-on-plans-for-privacy-sandbox-technologies): unlinkable trust tokens and which browser APIs remain

## Interview angle

1. Why didn't account lockout stop credential stuffing? *Hint:* Each account is tried once; all 10,034 takeovers still happened and 604 real people were locked out. *Follow-up:* What would you do after a few failures instead of locking?
2. Why don't per-IP limits work either? *Hint:* Residential proxies spread attempts across 100,000 addresses; the limit refused 3,013 real sign-ins from shared networks. *Follow-up:* Which keys would you rate limit on?
3. How do you check passwords against breach lists without sending them anywhere? *Hint:* Send the first 5 characters of the SHA-1 and compare the returned suffixes locally; takeovers fell to 1,981. *Follow-up:* When would you run the check?
4. What does a step-up on new devices cost and buy? *Hint:* 71 takeovers left, at 17,963 prompts a day. *Follow-up:* How would you decide a device is new?
5. Your sign-in form says "Incorrect email or password." Can attackers still tell who has an account? *Hint:* Yes, by timing if the hash only runs for real accounts (19,218 identified), or through sign-up. *Follow-up:* How would you test for timing leaks?
6. Should sign-up show "this email is already registered"? *Hint:* It identified all 20,002 customers; email the address instead. *Follow-up:* What does that cost people?
7. Why not put a CAPTCHA on every sign-up? *Hint:* 19,992 bots got through anyway, and 1,814 people were blocked, 303 using assistive technology. *Follow-up:* What would you do instead?
8. What do Privacy Pass and Private State Tokens add? *Hint:* An issuer vouches for a client without linking the token to them; people limited fell from 1,048 to 601, and 703 more bots got through on farmed tokens. *Follow-up:* Which issuers would you trust?

## Red flags

- "No account found with that email" on sign-in, reset or sign-up
- Account lockout as the main defense against stuffing
- Rate limits keyed only on IP address
- Passwords never checked against breach lists
- Forced password changes every 90 days
- A correct password from a new device trusted on its own
- A visual CAPTCHA on every sign-up with no accessible path
- New accounts allowed to send invites or messages immediately

## Challenges

1. **`pwnedCount`**: given a password and `fetchRange(prefix)`, which returns the range API's text body, compute the password's SHA-1 in uppercase hex, call `fetchRange` once with its first 5 characters, and return the count on the line whose suffix (compared case-insensitively) matches the rest of the hash, or 0 if none does. Lines are `SUFFIX:COUNT`, separated by `\r\n` or `\n`; padding lines have count 0.
2. **`createLoginLimiter`**: given `{ perAccount, perIp, windowMs }`, return `{ check, record }`. `check(account, ip, now)` returns `"deny"` if the address has at least `perIp` failures in the window, else `"challenge"` if the account has at least `perAccount` failures in the window, else `"allow"`; a failure counts while its time is greater than `now - windowMs`. `record(account, ip, ok, now)` adds a failure to both the account and the address when `ok` is false, and clears the account's failures (not the address's) when it is true.

```bash
npx vitest run --config vitest.challenges.config.ts 133-account-takeover-and-abuse-defense
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-25/133-account-takeover-and-abuse-defense).

## Go further

- [Chapter 75](../../part-17/75-webauthn-and-passkeys/) (WebAuthn and passkeys): the step-up that a stolen password cannot pass
- [Chapter 115](../../part-23/115-recognizing-agent-traffic/) (recognizing agent traffic): telling good automation from bad
- [Chapter 131](../131-session-theft-and-device-bound-sessions/) (session theft and device-bound sessions): what attackers do once they are in
- [Chapter 21](../../part-04/21-accessible-patterns/) (accessible patterns): building challenges everyone can complete
- [Chapter 50](../../part-14/50-feature-flags-and-rollouts/) (feature flags and rollouts): rolling out breach checks and step-up gradually
