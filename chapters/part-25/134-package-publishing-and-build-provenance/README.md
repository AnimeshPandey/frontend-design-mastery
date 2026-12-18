# 134 · Package Publishing and Build Provenance

> Level: L6 · Part 25 · Builds on: 74, 65, 131

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/134-package-publishing-and-build-provenance/).
<!-- casebook:end -->

## The problem

A design system team publishes `@acme/ui` to npm from a laptop with a token in `~/.npmrc`. One morning a developer on the team runs `npm install` in another project, and a dependency several levels down has a new patch version whose `postinstall` script searches the machine for credentials. It finds the npm token, lists every package the token can publish, and publishes each with the same script added. By lunch, every customer whose CI installs `@acme/ui` runs it, and their tokens start publishing too.

This is how the Shai-Hulud worm spread in September 2025. GitHub was notified on 14 September and removed more than 500 compromised packages; CISA's alert describes the worm authenticating to npm as each compromised developer, injecting code into their other packages and publishing them, and uploading stolen credentials to public repositories. Chapter 74 covered the consumer's basic defenses: lockfiles, a release-age delay and what provenance proves. This chapter is about the other half and the details: how a team publishes so that a stolen credential cannot publish, and how an app installs so that a malicious version runs nowhere and ships to no one.

## How it works

![Diagram](diagram.svg)

**How maintainers publish decides how far a worm spreads.** `spread` builds 5,000 maintainers with one to four packages each, every package a dependency of a few other maintainers' projects, and infects 5 of them. Each day, every compromised maintainer whose credentials can publish republishes all their packages with the worm, and every maintainer who installs one becomes compromised. The registry removes infected versions after 7 days. A compromise lands on a laptop 60% of the time and in CI otherwise.

- **Long-lived tokens on laptops and in CI**: 4,595 maintainers compromised and 9,156 packages republished in a week.
- **Granular tokens that expire after 7 days**: 1,722 and 1,411, because only a quarter of laptops hold a token young enough to use. GitHub's plan after the worm limits publishing tokens to seven days and deprecates classic tokens.
- **2FA on every local publish, tokens only in CI**: 244 and 166. A stolen laptop token is useless without the second factor, but CI secrets still publish. GitHub is also moving accounts from one-time codes to phishing-resistant FIDO keys, because codes can be phished in real time (chapter 75).
- **Trusted publishing from CI, tokens disallowed**: 23 and 10. With trusted publishing, generally available since July 2025, the registry accepts a short-lived OIDC credential from a specific workflow in a specific repository, so there is no token to steal; npm recommends then setting the package to disallow tokens entirely. The 23 come from stolen GitHub tokens that could push to the branch the publishing workflow runs on: the target moves from the token to the repository.
- **Plus a release environment that needs a reviewer**: 5, the ones it started with, and nothing republished. A protected environment holds the publishing job until a second person approves it.

**How an app installs decides whether a bad version runs.** `install` follows one app for a year: 40 malicious versions of packages in its dependency tree, most removed within hours and some lasting days, a quarter carrying their payload in code that runs in the app rather than at install time, and 30 security fixes the app needs. An update bot proposes new versions an hour after release; people merge them 1 to 72 hours later.

- **Caret ranges and no lockfile in CI**: 1,350 CI runs executed a malicious install script and 10 bad versions shipped to users.
- **A lockfile and a fast update bot**: 765 runs and 4 shipped. Every malicious version still reaches a bot pull request, whose CI runs its install script.
- **Plus a 1-day minimum release age**: 496 runs, because most malicious versions are gone before they are a day old, and 30 days of delay across the security fixes unless they are exempted by name. pnpm's `minimumReleaseAge` is in minutes and applies to transitive dependencies too.
- **Plus dependency install scripts blocked except an allowlist**: 0 runs, still 4 shipped. pnpm does not run dependencies' build scripts unless `allowBuilds` lists them, and `strictDepBuilds` fails the install when an unreviewed one appears; with npm, `--ignore-scripts` does it for everything.
- **Plus refusing versions with weaker trust evidence**: 3 shipped. pnpm's `trustPolicy: no-downgrade` refuses a version published with weaker evidence than an earlier one, such as a token-published release of a package that had always used trusted publishing, which is exactly what a worm produces. It only helps for packages that adopted trusted publishing or provenance.
- **A 7-day minimum release age instead**: 0 shipped, and 210 days of delay on security fixes.

Provenance itself, which npm generates automatically with trusted publishing from public repositories on GitHub Actions and GitLab, links a package to its source commit and build and logs it in Sigstore's public transparency log. npm's own documentation notes that it does not guarantee the package contains no malicious code; it tells you where to look.

## The code

- [`ecosystem`, `PUBLISHING`, `canPublish`, `spread`](package-publishing-and-build-provenance.ts): how publishing credentials decide a worm's reach
- [`badVersions`, `INSTALLS`, `install`](package-publishing-and-build-provenance.ts): how install settings decide what runs and ships

## Run it

```bash
npx tsx chapters/part-25/134-package-publishing-and-build-provenance/demo.ts
npx vitest run 134-package-publishing-and-build-provenance
```

<!-- demo-output:start -->
```text
MODEL: an install-script worm among package maintainers, and one app's CI pulling from the same registry
[1/2] 5,000 maintainers: a worm steals publishing credentials from every machine that installs an infected version
how maintainers publish                           maintainers compromised in 7 days  packages republished with the worm
------------------------------------------------  ---------------------------------  ----------------------------------
long-lived tokens on laptops and in CI            4595                               9156
granular tokens that expire after 7 days          1722                               1411
2FA on every local publish, tokens only in CI     244                                166
trusted publishing from CI, tokens disallowed     23                                 10
plus a release environment that needs a reviewer  5                                  0
[2/2] one app over a year: 40 malicious versions of packages in its tree, 30 security fixes it needs
how the app installs                                         CI runs that ran a malicious install script  malicious versions shipped to users  days of delay on security fixes
-----------------------------------------------------------  -------------------------------------------  -----------------------------------  -------------------------------
caret ranges and no lockfile in CI                           1350                                         10                                   0
lockfile, a bot proposes updates within an hour              765                                          4                                    0
plus a 1-day minimum release age                             496                                          4                                    30
plus dependency install scripts blocked except an allowlist  0                                            4                                    30
plus refusing versions with weaker trust evidence            0                                            3                                    30
a 7-day minimum release age instead                          0                                            0                                    210

RESULT: with long-lived tokens the worm reached 4595 maintainers and 9156 packages in a week; 7-day tokens left 1722; 2FA on local publishing left 244; trusted publishing with tokens disallowed left 23, through stolen GitHub tokens that could push to an unprotected release branch; a reviewed release environment left 5, the 5 it started with
        installing without a lockfile ran malicious install scripts in 1350 CI runs and shipped 10 bad versions; a lockfile with a fast bot cut that to 765 runs and 4; a 1-day minimum release age cut the runs to 496 and delayed fixes 30 days; blocking install scripts cut them to 0 and still shipped 4; refusing trust downgrades shipped 3; 7 days shipped 0 and delayed fixes 210 days
```
<!-- demo-output:end -->

## Trade-offs

Trusted publishing removes publishing tokens but ties releases to one CI provider and repository, needs a recent npm CLI (11.5.1 or later), and moves the attack to whoever can change the release workflow, so it needs branch protection and a reviewed release environment. Short-lived tokens and FIDO 2FA cost maintainers a step on every local publish. Blocking install scripts breaks the packages that need native builds until someone reviews and allows them, which is the point. Minimum release ages delay security fixes by the same amount unless exemptions are quick to grant, and attackers can wait out a short delay with a payload that only activates later. Trust policies only help for packages whose earlier releases carried provenance or a trusted publisher, and they refuse legitimate releases when a maintainer publishes from a laptop for once.

**Model limits:** each package has one to three dependent maintainers chosen at random; maintainers install at a fixed daily rate; a compromise always finds the credentials it can use; the registry removes every infected version after 7 days; malicious versions are removed after an exponential lifetime, 70% with a 6-hour mean and 30% with a 4-day mean; 30% of the affected packages had provenance before; CI runs 50 times a day and bot pull requests run CI 3 times; security fixes are never exempted from the release age.

## How it's done in production

- [CISA: widespread supply chain compromise impacting npm](https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem): how Shai-Hulud spread and what to rotate
- [GitHub: our plan for a more secure npm supply chain](https://github.blog/security/supply-chain-security/our-plan-for-a-more-secure-npm-supply-chain/): 7-day granular tokens, FIDO 2FA and trusted publishing
- [GitHub changelog: npm trusted publishing is generally available](https://github.blog/changelog/2025-07-31-npm-trusted-publishing-with-oidc-is-generally-available/) and [npm: trusted publishers](https://docs.npmjs.com/trusted-publishers): OIDC publishing, supported CI providers and disallowing tokens
- [npm: generating provenance statements](https://docs.npmjs.com/generating-provenance-statements): what provenance links and what it does not guarantee
- [pnpm: supply chain security](https://pnpm.io/supply-chain-security) and [settings](https://pnpm.io/settings): `allowBuilds`, `minimumReleaseAge`, `trustPolicy` and `blockExoticSubdeps`
- [SLSA v1.1 levels](https://slsa.dev/spec/v1.1/levels): build provenance from L1 (exists) to L3 (hardened, isolated builds)

## Interview angle

1. How did an install-script worm reach thousands of maintainers in days? *Hint:* Each infected install stole a publishing token and republished the victim's packages; 4,595 maintainers in a week with long-lived tokens. *Follow-up:* Which credential would you remove first?
2. What does trusted publishing change, and what does it not? *Hint:* No token to steal; the target becomes the repository and its release workflow, which let 23 through. *Follow-up:* How would you protect the release workflow?
3. Why move maintainers from one-time codes to FIDO keys? *Hint:* Codes can be phished in real time; FIDO keys are bound to the real site. *Follow-up:* What about publishing from CI?
4. Why block dependency install scripts? *Hint:* Most worm payloads run at install time; blocking took CI runs from 496 to 0. *Follow-up:* How do you handle packages that need native builds?
5. How long should a minimum release age be? *Hint:* One day cut malicious install runs from 765 to 496; seven days shipped nothing and delayed fixes 210 days. *Follow-up:* How would you exempt an urgent fix?
6. What does a provenance statement prove? *Hint:* Which repository, commit and workflow built the package; not that the code is safe. *Follow-up:* How would you use it at install time?
7. What is a trust downgrade, and why refuse one? *Hint:* A release with weaker evidence than earlier ones, such as a token publish after trusted publishing; it cut shipped versions from 4 to 3. *Follow-up:* When would it refuse a legitimate release?
8. Your company publishes an SDK. What is your publishing setup? *Hint:* Trusted publishing, tokens disallowed, a reviewed release environment, provenance, and FIDO 2FA for maintainers. *Follow-up:* What do you do the day a maintainer's laptop is compromised?

## Red flags

- An npm token in a laptop's `~/.npmrc` or a long-lived token in CI secrets
- Publishing from a laptop for a package that customers install automatically
- One-time-code 2FA as the only second factor for maintainers
- A release workflow any contributor can trigger without review
- CI that installs without a lockfile
- Dependency install scripts allowed by default
- Update bots that propose versions minutes after release with no age limit
- Treating provenance as proof that a package is safe

## Challenges

1. **`pickVersion`**: given versions `{ version, publishedAt }` (milliseconds), a range that is either exact (`1.4.1`) or caret (`^1.2.0`), and `{ now, minimumReleaseAgeMinutes, exempt }`, return the highest version that satisfies the range and is at least the minimum age old (any age when `exempt`), or `null`. Skip prereleases and compare numerically. A caret range allows changes that do not modify the left-most non-zero part: `^1.2.3` is `>=1.2.3 <2.0.0`, `^0.2.3` is `>=0.2.3 <0.3.0`, and `^0.0.3` is only `0.0.3`.
2. **`trustDowngrades`**: given a package's releases `{ version, publishedAt, evidence }`, with evidence `"trusted-publisher"`, `"provenance"` or `"none"` (strongest first), return the versions a no-downgrade policy refuses, in publish order: those published after any release with stronger evidence. Order by publish time, not version number.

```bash
npx vitest run --config vitest.challenges.config.ts 134-package-publishing-and-build-provenance
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-25/134-package-publishing-and-build-provenance).

## Go further

- [Chapter 74](../../part-17/74-supply-chain-and-third-party-scripts/) (supply chain and third-party scripts): lockfiles, release-age delays and what provenance proves
- [Chapter 65](../../part-16/65-monorepo-and-build-caching/) (monorepo and build caching): build pipelines and the caches a worm could poison
- [Chapter 131](../131-session-theft-and-device-bound-sessions/) (session theft and device-bound sessions): the same infostealer economics aimed at sessions
- [Chapter 75](../../part-17/75-webauthn-and-passkeys/) (WebAuthn and passkeys): phishing-resistant factors for maintainers
- [Chapter 135](../135-browser-incident-response/) (browser incident response): what to do once a bad version reached users
