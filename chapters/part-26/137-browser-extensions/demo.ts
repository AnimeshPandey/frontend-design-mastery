import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { MESSAGES, SHIP, STORES, expose, extUsers, messages, reach, ship, users } from "./browser-extensions.js";

section("MODEL: a web app whose users run extensions, and the extension the same company ships");

section("[1/3] 100,000 of your users; any of their extensions with access to every site can turn malicious in an update");
const es = users(mulberry32(137), 100_000);
const bad = es.filter((e) => e.malicious).length;
const st = STORES.map((s) => ({ how: s.how, ...expose(es, s) }));
table(
  ["where the app keeps its session", "users whose data was read", "sessions usable from another machine", "accounts that could be taken over"],
  st.map((r) => [r.how, String(r.read), String(r.offDevice), String(r.takeover)]),
);

section("[2/3] Shipping your own extension: 10,000 users, what a compromised update reaches on day one");
const xs = extUsers(mulberry32(1371), 10_000);
const sh = SHIP.map((s) => ({ how: s.how, ...ship(xs, s) }));
table(
  ["permissions", "installs per 10,000 store visitors (assumed)", "sites readable per user without a click", "extra clicks per user a month", "tasks it cannot do (%)"],
  sh.map((r) => [r.how, String(r.installs), String(r.standing), String(r.clicks), String(r.blockedPct)]),
);

section("[3/3] Your extension accepts requests from web pages; each of your site's 6 third-party scripts has a 1% yearly chance of a 3-day compromise");
const rs = reach(mulberry32(1372), 10_000, xs);
const ms = MESSAGES.map((m) => ({ how: m.how, ...messages(rs, m) }));
table(
  ["what the extension accepts", "expected users whose extension a hostile page triggered", "confirmations per user a year"],
  ms.map((r) => [r.how, String(r.hit), String(r.prompts)]),
);

result([
  `${bad} of 100,000 users ran a malicious extension; tokens in localStorage let ${st[0]!.offDevice} sessions be used elsewhere; an HttpOnly cookie ${st[1]!.offDevice} and ${st[1]!.takeover} takeovers, against ${st[0]!.takeover} for localStorage, because the cookies API needs no visit; binding the cookie to the device made it ${st[2]!.offDevice} and ${st[2]!.takeover}; a passkey step-up made takeovers ${st[3]!.takeover} while ${st[3]!.read} users still had data read`,
  `access to every site let a compromised update read ${sh[0]!.standing} sites per user with ${sh[0]!.installs} installs; your own domains only ${sh[1]!.standing} sites but ${sh[1]!.blockedPct}% of tasks impossible; adding activeTab kept ${sh[2]!.standing} and cost ${sh[2]!.clicks} clicks a month; per-site grants ${sh[3]!.standing} sites and ${sh[3]!.clicks} clicks`,
  `acting on every message let hostile pages trigger ${ms[0]!.hit} users' extensions; checking event.source still ${ms[1]!.hit}; externally_connectable for your origins ${ms[2]!.hit}, all through a compromised script on your own site; a confirm in the popup ${ms[3]!.hit} for ${ms[3]!.prompts} confirmations a year`,
]);
