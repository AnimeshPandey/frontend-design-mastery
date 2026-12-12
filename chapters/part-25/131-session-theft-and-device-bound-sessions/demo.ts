import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DETECT, REFRESH, STORAGE, detect, refresh, sessions, storage, victims } from "./session-theft-and-device-bound-sessions.js";

section("MODEL: a business app whose users are hit by XSS in the page or by infostealer malware on their laptops");

section("[1/3] 10,000 compromised users: where the session credential lives");
const vs = victims(mulberry32(131), 10_000);
const st = STORAGE.map((s) => ({ how: s.how, ...storage(vs, s) }));
table(
  ["where the credential lives", "attacker hours per XSS victim", "attacker hours per infostealer victim", "sign-ins per person per month"],
  st.map((r) => [r.how, r.xss.toFixed(1), r.stealer.toFixed(1), String(r.signIns)]),
);

section("[2/3] 100,000 sessions a day, 200 of them replayed by attackers");
const ss = sessions(mulberry32(1311), 100_000, 200);
const de = DETECT.map((d) => ({ how: d.how, ...detect(ss, d) }));
table(
  ["server-side check", "stolen sessions cut off", "legitimate sessions signed out", "legitimate step-up prompts"],
  de.map((r) => [r.how, String(r.caught), String(r.signedOut), String(r.prompts)]),
);

section("[3/3] 10,000 refresh tokens stolen by XSS from apps that must keep tokens in the browser");
const re = REFRESH.map((r) => ({ how: r.how, ...refresh(vs, r) }));
table(
  ["refresh token protection", "attacker hours per stolen token", "stolen tokens working over a day"],
  re.map((r) => [r.how, r.mean.toFixed(1), String(r.overADay)]),
);

result([
  `tokens in localStorage gave each XSS victim's attacker ${st[0]!.xss.toFixed(1)} hours and each infostealer victim's ${st[0]!.stealer.toFixed(1)}; a BFF cut XSS to ${st[2]!.xss.toFixed(1)} hours of riding the open page but left infostealers ${st[2]!.stealer.toFixed(1)}; a 12-hour session cut that to ${st[3]!.stealer.toFixed(1)} at ${st[3]!.signIns} sign-ins a month; device-bound sessions cut it to ${st[4]!.stealer.toFixed(1)} with one sign-in`,
  `signing out on any IP change cut off ${de[1]!.caught} of 200 stolen sessions and signed out ${de[1]!.signedOut} people; country or user agent changes caught ${de[2]!.caught} and signed out ${de[2]!.signedOut}; a passkey step-up on network changes caught ${de[3]!.caught} with ${de[3]!.signedOut} signed out and ${de[3]!.prompts} prompts; adding failed device-bound refreshes caught ${de[4]!.caught}`,
  `a stolen 30-day refresh token worked ${re[0]!.mean.toFixed(1)} hours; rotation with the token kept in storage cut that to ${re[1]!.mean.toFixed(1)}, but keeping it only in memory left ${re[2]!.overADay} tokens working over a day, because a reloaded page starts a new token family and never trips reuse detection; DPoP binding cut it to ${re[3]!.mean.toFixed(2)}, and server nonces to ${re[4]!.mean.toFixed(2)}`,
]);
