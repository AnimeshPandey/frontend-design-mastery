import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CONSENT, LIMITS, SIGNALS, charges, consent, limit, score, sessions } from "./fraud-signals-without-fingerprinting.js";

section("MODEL: a store's checkout, 100,000 honest sessions and 2,000 fraudulent ones a month, 35% of them in the EU");

const ss = sessions(mulberry32(142), 100_000, 2_000);
const total = ss.filter((s) => s.fraud).reduce((a, s) => a + s.amount, 0);
section(`[1/3] Which signals: $${total} of fraudulent orders attempted`);
const sg = SIGNALS.map((s) => ({ how: s.how, ...score(ss, s) }));
table(
  ["signals", "fraud let through ($)", "honest customers blocked", "honest customers asked to step up"],
  sg.map((r) => [r.how, String(r.lost), String(r.blocked), String(r.challenged)]),
);

section("[2/3] A fingerprint needs consent in the EU unless strictly necessary; fraudsters decline");
const cn = CONSENT.map((c) => ({ how: c.how, ...consent(ss, c) }));
table(
  ["approach", "fraud let through ($)", "honest customers blocked", "EU sessions read without consent"],
  cn.map((r) => [r.how, String(r.lost), String(r.blocked), String(r.unconsented)]),
);

section("[3/3] A day of card testing: 5,000 small charges with stolen cards among 50,000 honest checkouts");
const cs = charges(mulberry32(1421), 50_000, 5_000);
const lm = LIMITS.map((l) => ({ how: l.how, ...limit(cs, l) }));
table(
  ["velocity limit", "card tests answered", "honest checkouts blocked", "honest checkouts challenged"],
  lm.map((r) => [r.how, String(r.answered), String(r.blocked), String(r.challenged)]),
);

result([
  `a device fingerprint let $${sg[0]!.lost} of fraud through and blocked ${sg[0]!.blocked} honest customers; first-party signals $${sg[1]!.lost} and ${sg[1]!.blocked}; adding Private State Tokens ${sg[2]!.blocked} blocked; a step-up instead of a block $${sg[3]!.lost} with ${sg[3]!.blocked} blocked and ${sg[3]!.challenged} asked to step up`,
  `fingerprinting without asking read ${cn[0]!.unconsented} EU sessions without consent; asking let $${cn[1]!.lost} through because fraudsters decline; blocking those who decline stopped them but blocked ${cn[2]!.blocked} honest customers; no fingerprint at all $${cn[3]!.lost} and ${cn[3]!.blocked}`,
  `with no limits ${lm[0]!.answered} card tests got an answer; a per-IP limit ${lm[1]!.answered} while blocking ${lm[1]!.blocked} honest buyers on shared addresses; closing stolen card ranges ${lm[2]!.answered} and ${lm[2]!.blocked}; a step-up for guests after a decline spike ${lm[3]!.answered}, blocking ${lm[3]!.blocked} and challenging ${lm[3]!.challenged}`,
]);
