import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, LINKS, METHODS, attacks, check, claims, linkPolicy, methods, visits } from "./fedcm-and-federated-sign-in.js";

section("MODEL: a site that offers 'Sign in with' one identity provider, across browsers with and without third-party cookies");

section("[1/3] 100,000 page views carry the sign-in button; 5% start a sign-in");
const vs = visits(mulberry32(139), 100_000);
const ms = METHODS.map((m) => ({ how: m.how, ...methods(vs, m) }));
table(
  ["sign-in method", "sign-ins completed", "sign-ins that cannot work", "full-page navigations", "page views the IdP saw with no sign-in"],
  ms.map((r) => [r.how, String(r.completed), String(r.broken), String(r.navigations), String(r.seen)]),
);

section("[2/3] 10,000 attempts to sign in with a token that should not work");
const as = attacks(mulberry32(1391), 10_000);
const cs = CHECKS.map((c) => ({ how: c.how, ...check(as, c) }));
table(
  ["what the site checks", "accounts taken over", "victims signed into the attacker's account"],
  cs.map((r) => [r.how, String(r.takeovers), String(r.wrongAccount)]),
);

section("[3/3] First federated sign-ins whose email matches an existing account: 20,000 owners and 100 attackers");
const cl = claims(mulberry32(1392), 20_000, 100);
const ls = LINKS.map((l) => ({ how: l.how, ...linkPolicy(cl, l) }));
table(
  ["linking rule", "accounts taken over", "people asked to sign in to link", "duplicate accounts"],
  ls.map((r) => [r.how, String(r.takeovers), String(r.prompts), String(r.duplicates)]),
);

result([
  `an iframe button that needs third-party cookies left ${ms[0]!.broken} sign-ins unable to work and let the IdP see ${ms[0]!.seen} page views with no sign-in; a redirect worked everywhere for ${ms[2]!.navigations} full-page navigations; FedCM alone broke ${ms[3]!.broken}; FedCM with a redirect fallback completed ${ms[4]!.completed} with ${ms[4]!.navigations} navigations and ${ms[4]!.seen} page views seen`,
  `trusting a decoded token let ${cs[0]!.takeovers} accounts be taken over; verifying signature and expiry ${cs[1]!.takeovers}; adding iss and aud ${cs[2]!.takeovers} with ${cs[2]!.wrongAccount} victims signed into an attacker's account; a session-bound nonce ${cs[3]!.takeovers} and ${cs[3]!.wrongAccount}`,
  `linking on a matching email gave ${ls[0]!.takeovers} takeovers; on email_verified ${ls[1]!.takeovers}; on a trusted IdP's verification ${ls[2]!.takeovers}, asking ${ls[2]!.prompts} people to sign in and creating ${ls[2]!.duplicates} duplicates; always asking ${ls[3]!.takeovers} takeovers, ${ls[3]!.prompts} prompts and ${ls[3]!.duplicates} duplicates`,
]);
