import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CHALLENGES, ENUMERATION, STUFFING, attempts, challenge, enumerate, people, signups, stuffing } from "./account-takeover-and-abuse-defense.js";

section("MODEL: a business app's sign-in, password reset and sign-up forms under attack");

section("[1/3] one day: 1,000,000 stolen email and password pairs from 100,000 proxy addresses, and 300,000 real sign-ins");
const as = attempts(mulberry32(133), 1_000_000);
const ps = people(mulberry32(1331), 300_000);
const st = STUFFING.map((s) => ({ how: s.how, ...stuffing(as, ps, s) }));
table(
  ["defense", "accounts taken over", "real sign-ins refused or locked", "password resets forced", "step-up prompts"],
  st.map((r) => [r.how, String(r.taken), String(r.refused), String(r.resets), String(r.prompts)]),
);

section("[2/3] an attacker checks 100,000 email addresses, 20% of them customers");
const en = ENUMERATION.map((e) => ({ how: e.how, ...enumerate(mulberry32(1332), 100_000, e) }));
table(
  ["what the forms reveal", "customers identified", "wrong guesses"],
  en.map((r) => [r.how, String(r.found), String(r.wrong)]),
);

section("[3/3] one day of sign-ups: 50,000 from bots and 20,000 from people, 4% using assistive technology");
const ss = signups(mulberry32(1333), 50_000, 20_000);
const ch = CHALLENGES.map((c) => ({ how: c.how, ...challenge(ss, c) }));
table(
  ["sign-up defense", "bot accounts able to send invites", "people blocked", "of them using assistive technology", "people challenged or limited"],
  ch.map((r) => [r.how, String(r.abuse), String(r.blocked), String(r.assistiveBlocked), String(r.friction)]),
);

result([
  `credential stuffing took over ${st[0]!.taken} accounts; locking after 5 failures and limiting per IP address left all ${st[1]!.taken} and refused ${st[1]!.refused} and ${st[2]!.refused} real sign-ins; refusing breached passwords cut it to ${st[3]!.taken} at ${st[3]!.resets} forced resets; a new-device step-up cut it to ${st[4]!.taken} at ${st[4]!.prompts} prompts`,
  `saying whether an account exists identified ${en[0]!.found} customers; one message with uneven hashing still identified ${en[1]!.found} by timing, with ${en[1]!.wrong} wrong guesses; even timing with a revealing sign-up form identified ${en[2]!.found}; answering the same everywhere identified ${en[3]!.found}`,
  `with no challenge ${ch[0]!.abuse} bot accounts could send invites; a puzzle for everyone left ${ch[1]!.abuse} and blocked ${ch[1]!.blocked} people, ${ch[1]!.assistiveBlocked} of them using assistive technology; limiting risky new accounts instead left ${ch[3]!.abuse} and blocked nobody; trust tokens cut the people limited from ${ch[3]!.friction} to ${ch[4]!.friction} and let ${ch[4]!.abuse - ch[3]!.abuse} more bots through`,
]);
