# 138 · Agentic Browsers on Your Site

> Level: L6 · Part 26 · Builds on: 92, 108, 109, 130

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/138-agentic-browsers-on-your-site/).
<!-- casebook:end -->

## The problem

Agentic browsers read your pages and click your buttons for the people who use them. The agent runs inside the user's own browser with the user's cookies, so to your server it looks like the user. Chapter 92 secured an agent you build; this chapter is about the agents other companies build, arriving at a site you run.

Two things go wrong. Your pages become an attack channel: an attacker plants instructions in a post, review or listing, and an agent that reads them may follow them. In August 2025 Brave showed this against Perplexity's Comet: a hidden instruction in a Reddit comment led the agent, asked only to summarize the page, to fetch the user's email address and a one-time code and post both in a reply. And your site becomes a target: an agent hijacked anywhere can come to you carrying the user's session. In the demo, 5,000 hijacked agents a month complete 2208 purchases, messages and email changes, and an in-page confirmation dialog stops none of them.

## How it works

![Diagram: your content feeds agents, then hijacked agents act, then step-up](diagram.svg)

`payloads` plants instructions in 100 of the marketplace's 200,000 posts; each has a 70% chance of being hidden from people with CSS tricks or HTML comments (64 are). `hygiene` counts how often agents read them in a month, then applies two published attack success rates: 11.2% for Claude in Chrome with its August 2025 mitigations, and 1.4% for Claude Opus 4.5 with Anthropic's improved safeguards against an adaptive attacker in November 2025. The two come from different test sets; the model applies each per read. Rendering posts as written gave 51901 reads and 5813 hijacks at the higher rate. Stripping hidden text and HTML comments when rendering user content cut reads to 20174. Removing posts readers report cut them to 912, since readers can report only what they can see, which is why stripping hidden text comes first. A scanner at post time cut them to 590: 66 hijacks at 11.2% and 8 at 1.4%, with 400 honest posts held for review. Site hygiene and agent robustness multiply; neither brings the count to zero alone.

`attempts` sends 5,000 hijacked agents a month to your site with the user's session: reads, messages, purchases and email changes, mostly to new payees and strangers. Some agents ask their user before purchases and messages, as Google says Chrome's agent does, and in the model users approve 30% of the prompts they did not expect. `succeeds` applies your defense. With nothing but the session cookie, 2208 harmful actions went through and $97519 was spent. An in-page "are you sure?" dialog changed nothing, because to an agent it is one more button. A passkey step-up on every purchase, message and email change cut harmful actions to 96, because the agent cannot complete a passkey ceremony without the user's touch, but it cost 20.51 prompts per genuine user a month. Step-up only for new payees or recipients, amounts over $100 and email changes allowed 224 and $5824 for 1.2 prompts. The 2009 data reads went through under every defense.

`policy` adds 50,000 tasks people delegate to agents on purpose. Allowing every agent completed all 50,000 and allowed 2208 harmful actions. Blocking traffic detected as automation, which the demo assumes catches 35% of agents running in a real browser, lost 17500 legitimate tasks and still allowed 1435. Allowing agents with risk-based step-up completed 45972, losing only risky tasks the person was not around to approve, with 224 harmful. Adding the block on top cut harmful actions to 146 and completed tasks to 29882.

## The code

- [`payloads`, `HYGIENE`, `liveShare`, `hygiene`](agentic-browsers-on-your-site.ts): planted instructions agents read, by content hygiene
- [`attempts`, `DEFENSES`, `succeeds`, `defend`](agentic-browsers-on-your-site.ts): what hijacked agents complete with the user's session
- [`tasks`, `POLICIES`, `policy`](agentic-browsers-on-your-site.ts): legitimate delegated tasks against harm, by policy toward agents

## Run it

```bash
npx tsx chapters/part-26/138-agentic-browsers-on-your-site/demo.ts
npx vitest run 138-agentic-browsers-on-your-site
```

<!-- demo-output:start -->
```text
MODEL: a marketplace with user posts and messaging, visited by people and by AI agents acting in their browsers
[1/3] 100 posts carry planted instructions; agents read them, and follow them at a published rate of 11.2% or 1.4%
what the site does with user content                   agent reads of planted instructions a month  hijacks at 11.2%  hijacks at 1.4%  honest posts held for review
-----------------------------------------------------  -------------------------------------------  ----------------  ---------------  ----------------------------
render user content as posted                          51901                                        5813              727              0
strip hidden text and HTML comments from user content  20174                                        2259              282              0
plus removing posts readers report                     912                                          102               13               0
plus an injection scanner when content is posted       590                                          66                8                400
[2/3] 5,000 hijacked agents a month arrive at your site carrying the user's session
site defense                                                            data reads  purchases, messages and email changes done  money lost ($)  step-ups per genuine user a month
----------------------------------------------------------------------  ----------  ------------------------------------------  --------------  ---------------------------------
nothing beyond the session cookie                                       2009        2208                                        97519           0
an in-page 'are you sure?' dialog                                       2009        2208                                        97519           0
passkey step-up on every purchase, message and email change             2009        96                                          3064            20.51
step-up only for new payees or recipients, over $100, or email changes  2009        224                                         5824            1.2
[3/3] 50,000 tasks people delegate to agents each month, plus the same 5,000 hijacked agents
policy toward agents                                 delegated tasks completed  harmful actions done
---------------------------------------------------  -------------------------  --------------------
allow every agent                                    50000                      2208
block traffic detected as automation                 32500                      1435
allow agents, step up risky actions                  45972                      224
block detected automation and step up risky actions  29882                      146

RESULT: rendering posts as written gave agents 51901 reads of planted instructions and 5813 hijacks at 11.2%; stripping hidden text cut reads to 20174; reports to 912; a scanner to 590, 66 hijacks at 11.2% and 8 at 1.4%, holding 400 honest posts
        with nothing but the session, hijacked agents did 2208 harmful actions and spent $97519; an in-page dialog changed nothing (2208); step-up on every action cut it to 96 and $3064 for 20.51 prompts per user a month; risk-based step-up 224 and $5824 for 1.2; 2009 data reads went through under every defense
        allowing every agent completed 50000 delegated tasks with 2208 harmful actions; blocking detected automation lost 17500 tasks and still allowed 1435; risk-based step-up completed 45972 with 224 harmful; adding the block on top 29882 and 146
```
<!-- demo-output:end -->

## Trade-offs

Stripping hidden text from user content is cheap and loses little: people cannot see it anyway, though some legitimate formatting (spoiler tags, collapsed sections) needs an exception that does not hide text from people. Scanning for injected instructions holds honest posts and turns into a contest with attackers who rephrase, so use it to queue posts for review, not as the only defense. Step-up is the one control an agent cannot click through, and it costs friction: on everything it is unusable, so spend it on actions that move money, add a recipient or change how the account is recovered. Blocking agents loses the customers who use them and misses agents that look like browsers; if you must limit them, do it per action, not per visitor.

The browser vendors are adding their own defenses. Google describes a separate model that reviews each proposed action without seeing raw page content, origin sets that separate sites an agent may only read from sites it may act on, and confirmations before purchases, payments, messages and sign-ins. Your site should not depend on them: you do not know which agent is visiting, or how it was configured.

**Model limits:** published attack success rates are applied per read although they were measured per test case or per attack attempt; hijacked agents arrive at a fixed rate; agents ask their user with a fixed chance; detection of automation is an assumed 35%; a passkey step-up is approved by mistake 5% of the time. Agents that read data and send it elsewhere are counted as reads, not harm, though for many sites that is the harm.

## How it's done in production

- [Google: architecting security for agentic capabilities in Chrome](https://blog.google/security/architecting-security-for-agentic/): indirect prompt injection as the main threat, a user alignment critic that sees only metadata about each action, agent origin sets, and confirmations before consequential actions
- [Anthropic: piloting Claude in Chrome](https://claude.com/resources/articles/claude-for-chrome): 123 test cases across 29 attack scenarios, attack success cut from 23.6% to 11.2%, high-risk site categories blocked, and confirmation before publishing, purchasing or sharing personal data
- [Anthropic: mitigating prompt injection in browser use](https://www.anthropic.com/research/prompt-injection-defenses): attack success against an adaptive attacker, with improved safeguards, of 1.4% for Claude Opus 4.5, 1.9% for Sonnet 4.5 and 2.4% for Haiku 4.5
- [Brave: indirect prompt injection in Perplexity Comet](https://brave.com/blog/comet-prompt-injection/): instructions hidden in a Reddit comment that led an agent to send the user's email address and one-time code to the attacker
- [OWASP LLM01:2026: prompt injection](https://genai.owasp.org/llm2026/llm012026-prompt-injection/): direct and indirect injection, and mitigations such as input and output filtering, least privilege, human approval for high-risk actions and separating untrusted content

## Interview angle

1. Why is an agentic browser hard for a site to tell apart from its user? *Hint:* It runs in the user's own browser with the user's cookies and session; blocking detected automation caught an assumed 35% and lost 17500 legitimate tasks. *Follow-up:* What signal, if any, would you trust?
2. Your marketplace has user posts. How can they hurt agents that visit? *Hint:* Planted instructions, mostly hidden from people; rendering posts as written gave agents 51901 reads and 5813 hijacks at 11.2%. *Follow-up:* Why strip hidden text before relying on reports?
3. A product manager proposes a confirmation dialog before purchases. Does it stop a hijacked agent? *Hint:* No: the agent clicks it like any button, and harmful actions stayed at 2208. *Follow-up:* What can the agent not do for the user?
4. Where would you put step-up for agent traffic? *Hint:* On new payees or recipients, amounts over a limit and recovery changes: 224 harmful actions for 1.2 prompts per user a month, against 96 for 20.51 prompts when stepping up on everything. *Follow-up:* How do you add velocity limits without punishing power users?
5. What stays exposed even with step-up? *Hint:* Reads: an agent with the session can read everything the user can, 2009 reads in the demo. *Follow-up:* Which data would you move behind a fresh authentication?
6. What are browser vendors doing about prompt injection, and why should you not rely on it? *Hint:* Action review by a separate model, read-only versus read-write origins, confirmations, and published attack rates of 11.2% in August 2025 and 1.4% in November 2025; you cannot know which agent or settings a visitor uses. *Follow-up:* How would your threat model change if one vendor's agent became dominant?
7. How do you serve people who delegate tasks to agents without inviting hijacked ones? *Hint:* Allow agents, keep pages free of hidden content, and step up only on risky actions: 45972 of 50,000 tasks done with 224 harmful. *Follow-up:* What would an agent-specific delegation flow look like (chapter 109)?
8. What would you log to investigate an agent-driven incident? *Hint:* Which actions needed step-up and whether it passed, new payees and recipients, the posts the session viewed before acting, and velocity per session. *Follow-up:* How long would you keep those logs, and who can see them?

## Red flags

- User content rendered with hidden text, zero-size fonts or HTML comments intact
- Confirmation dialogs presented as protection against automated actions
- Step-up on every action, which trains people to approve without reading
- Blanket blocking of agents with no measure of the customers lost
- No step-up on adding a payee, a message recipient or a recovery method
- Trusting a browser vendor's agent safeguards to protect your users

## Challenges

1. **`visibleText`**: given a small element tree with inline styles and attributes, return the text a person can see: skip comments, the `hidden` attribute, `display: none`, `visibility: hidden`, `opacity: 0`, a zero font size, and text whose inherited color equals its inherited background (black on white by default, compared without case), then join and collapse whitespace.
2. **`stepUpReasons`**: for a read, purchase, message or email change, return the reasons it needs a step-up in this order: email change, a recipient not in the known list, an amount over the limit, and velocity, meaning three or more earlier consequential actions at most ten minutes before it, inclusive. Reads never need one.

```bash
npx vitest run --config vitest.challenges.config.ts 138-agentic-browsers-on-your-site
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-26/138-agentic-browsers-on-your-site).

## Go further

- [Chapter 92](../../part-20/92-agent-ui-security-and-evals/) (agent UI security and evals): the same injection from the side of the agent you build
- [Chapter 108](../../part-22/108-apps-that-agents-can-use/) (apps that agents can use): designing pages and APIs agents can use on purpose
- [Chapter 109](../../part-22/109-delegated-authority-for-agents/) (delegated authority for agents): scoped grants instead of the user's whole session
- [Chapter 130](../../part-25/130-clickjacking-and-ui-redressing/) (clickjacking and UI redressing): another way to get a click the user never meant
- [Chapter 133](../../part-25/133-account-takeover-and-abuse-defense/) (account takeover and abuse defense): step-up and velocity limits for human attackers
